import type {
  FormBlock,
  FormResult,
  FormType,
  Outcome,
  ReviewEntry,
  StoredAnswer,
} from '../types.js'
import {
  getScaleBounds,
  isInputBlock,
  isString,
  optionValues,
  parseChoiceList,
  parseNumber,
  valuesFromAnswers,
} from './answerValues.js'
import { getVisibleBlocks } from './conditions.js'

export type ScoreAnswersResult = {
  /** The best matching outcome of an assessment, with its description. */
  outcome: Outcome | null
  /** Per scored question; filled for quizzes only. */
  review: ReviewEntry[]
  result: FormResult
}

type ReadAnswerKey = {
  correct: string[]
  optionPoints: Map<string, number>
  points: number
}

const defaultQuestionPoints = 1

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const roundTo = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/**
 * Reads the `answerKeys` json field defensively: anything that is not shaped like an answer key is
 * ignored. The first entry for a field wins.
 */
export const readAnswerKeys = (raw: unknown): Map<string, ReadAnswerKey> => {
  const keys = new Map<string, ReadAnswerKey>()
  if (!Array.isArray(raw)) {
    return keys
  }
  for (const entry of raw as unknown[]) {
    if (!isRecord(entry) || !isString(entry.field) || keys.has(entry.field)) {
      continue
    }
    const optionPoints = new Map<string, number>()
    for (const option of Array.isArray(entry.optionPoints)
      ? (entry.optionPoints as unknown[])
      : []) {
      if (isRecord(option) && isString(option.value)) {
        const points = parseNumber(option.points)
        if (points !== undefined && !optionPoints.has(option.value)) {
          optionPoints.set(option.value, points)
        }
      }
    }
    const points = parseNumber(entry.points)
    keys.set(entry.field, {
      correct: Array.isArray(entry.correct) ? (entry.correct as unknown[]).filter(isString) : [],
      optionPoints,
      points: points !== undefined && points >= 0 ? points : defaultQuestionPoints,
    })
  }
  return keys
}

const hasSameMembers = (first: readonly string[], second: readonly string[]): boolean => {
  const firstSet = new Set(first)
  const secondSet = new Set(second)
  return firstSet.size === secondSet.size && [...firstSet].every((entry) => secondSet.has(entry))
}

const chosenValues = (block: FormBlock, stored: string | undefined): string[] => {
  if (stored === undefined) {
    return []
  }
  if (block.blockType === 'multiSelect') {
    return parseChoiceList(stored) ?? []
  }
  return stored.trim() === '' ? [] : [stored.trim()]
}

const toResult = (
  score: number,
  maxScore: number,
  passed: boolean | null,
  outcome: Outcome | null,
): FormResult => {
  const percentage =
    maxScore > 0 ? Math.min(100, Math.max(0, roundTo((score / maxScore) * 100, 2))) : 0
  return {
    maxScore: roundTo(maxScore, 6),
    outcome: outcome ? { description: outcome.description ?? null, title: outcome.title } : null,
    passed,
    percentage,
    score: roundTo(score, 6),
  }
}

const scoreQuiz = (
  questions: readonly (FormBlock & { name: string })[],
  answerMap: ReadonlyMap<string, string>,
  keys: ReadonlyMap<string, ReadAnswerKey>,
  passMark: number | null | undefined,
): ScoreAnswersResult => {
  const review: ReviewEntry[] = []
  let score = 0
  let maxScore = 0

  for (const block of questions) {
    const key = keys.get(block.name)
    const isChoiceQuestion = ['multiSelect', 'radio', 'select'].includes(block.blockType)
    if (!isChoiceQuestion || !key) {
      continue
    }
    const existingOptions = optionValues(block)
    const correctValues = key.correct.filter((value) => existingOptions.includes(value))
    if (correctValues.length === 0) {
      continue
    }
    const chosen = chosenValues(block, answerMap.get(block.name))
    const isCorrect =
      block.blockType === 'multiSelect'
        ? chosen.length > 0 && hasSameMembers(chosen, correctValues)
        : chosen.length === 1 && correctValues.includes(chosen[0] ?? '')
    maxScore += key.points
    if (isCorrect) {
      score += key.points
    }
    review.push({ correct: isCorrect, correctValues, field: block.name })
  }

  const result = toResult(score, maxScore, null, null)
  const passed = typeof passMark === 'number' ? result.percentage >= passMark : null
  return { outcome: null, result: { ...result, passed }, review }
}

const scoreAssessment = (
  questions: readonly (FormBlock & { name: string })[],
  answerMap: ReadonlyMap<string, string>,
  keys: ReadonlyMap<string, ReadAnswerKey>,
  outcomes: readonly Outcome[],
): ScoreAnswersResult => {
  let score = 0
  let maxScore = 0

  for (const block of questions) {
    const stored = answerMap.get(block.name)
    if (block.blockType === 'scale') {
      const chosen = parseNumber(stored)
      score += chosen ?? 0
      maxScore += getScaleBounds(block).max
      continue
    }
    if (!['multiSelect', 'radio', 'select'].includes(block.blockType)) {
      continue
    }
    const optionPoints = keys.get(block.name)?.optionPoints
    if (!optionPoints) {
      continue
    }
    const pointsFor = (value: string): number => optionPoints.get(value) ?? 0
    const available = optionValues(block).map(pointsFor)
    for (const value of chosenValues(block, stored)) {
      score += pointsFor(value)
    }
    maxScore +=
      block.blockType === 'multiSelect'
        ? available.reduce((sum, points) => sum + Math.max(0, points), 0)
        : Math.max(0, ...available)
  }

  let outcome: Outcome | null = null
  for (const candidate of outcomes) {
    if (
      Number.isFinite(candidate?.fromScore) &&
      candidate.fromScore <= score &&
      (outcome === null || candidate.fromScore > outcome.fromScore)
    ) {
      outcome = candidate
    }
  }

  return { outcome, result: toResult(score, maxScore, null, outcome), review: [] }
}

/**
 * Scores a submission on the server. `answers` are the normalised answers from
 * `validateAnswers`; visibility is worked out again from them, so hidden questions count neither
 * in the score nor in the maximum. Returns null for forms and surveys.
 */
export const scoreAnswers = (args: {
  answerKeys: unknown
  answers: readonly StoredAnswer[]
  blocks: readonly FormBlock[]
  formType: FormType
  outcomes?: null | readonly Outcome[]
  passMark?: null | number
}): ScoreAnswersResult | null => {
  const { answerKeys, answers, blocks, formType, outcomes, passMark } = args
  if (formType !== 'quiz' && formType !== 'assessment') {
    return null
  }

  const answerMap = new Map<string, string>()
  for (const { field, value } of answers) {
    if (!answerMap.has(field)) {
      answerMap.set(field, value)
    }
  }

  const seen = new Set<string>()
  const questions = getVisibleBlocks(blocks, valuesFromAnswers(answers))
    .filter(isInputBlock)
    .filter((block) => {
      const isNew = !seen.has(block.name)
      seen.add(block.name)
      return isNew
    })
  const keys = readAnswerKeys(answerKeys)

  return formType === 'quiz'
    ? scoreQuiz(questions, answerMap, keys, passMark)
    : scoreAssessment(questions, answerMap, keys, Array.isArray(outcomes) ? outcomes : [])
}
