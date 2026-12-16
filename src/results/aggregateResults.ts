import { isString, parseBoolean, parseChoiceList, parseNumber } from '../engine/answerValues.js'
import { readAnswerKeys } from '../engine/scoreAnswers.js'
import type { FormBlock, FormType } from '../types.js'

export type SubmissionRow = {
  result?: null | {
    outcome?: null | { title?: null | string }
    passed?: boolean | null
    percentage?: null | number
  }
  submissionData?: null | { field?: null | string; value?: null | string }[]
}

export type ResultsInput = {
  /** The form's `answerKeys` json, as stored. Absent when the user may not read it. */
  answerKeys: unknown
  blocks: readonly FormBlock[]
  formType: FormType | null | undefined
  /** Submissions, newest first. */
  rows: readonly SubmissionRow[]
}

export type OptionCount = {
  correct: boolean
  count: number
  /** The option no longer exists in the form; counted under the value it was stored with. */
  isRemoved: boolean
  label: string
  percent: number
  value: string
}

type QuestionBase = {
  /** Submissions that answered this question. */
  answered: number
  field: string
  label: string
}

export type ChoiceQuestionSummary = QuestionBase & {
  kind: 'choice'
  options: OptionCount[]
}

export type NumberQuestionSummary = QuestionBase & {
  average: null | number
  kind: 'number'
  max: null | number
  min: null | number
}

export type CheckboxQuestionSummary = QuestionBase & {
  checked: number
  checkedPercent: number
  kind: 'checkbox'
  unchecked: number
  uncheckedPercent: number
}

export type TextQuestionSummary = QuestionBase & {
  kind: 'text'
  latest: string[]
}

export type QuestionSummary =
  | CheckboxQuestionSummary
  | ChoiceQuestionSummary
  | NumberQuestionSummary
  | TextQuestionSummary

export type OutcomeCount = {
  count: number
  title: string
}

export type ResultsTotals = {
  averagePercentage: null | number
  /** Outcome titles with the number of submissions that got each. Assessments only. */
  outcomes: OutcomeCount[]
  /** Submissions that passed. Quizzes only; null without any `passed` value. */
  passed: null | number
  /** Submissions that carry a score. */
  scored: number
  submissions: number
}

export type ResultsSummary = {
  questions: QuestionSummary[]
  totals: ResultsTotals
}

export const latestAnswerCount = 5

const maxLatestAnswerLength = 1000

const choiceBlockTypes: ReadonlySet<string> = new Set(['multiSelect', 'radio', 'select'])
const numberBlockTypes: ReadonlySet<string> = new Set(['number', 'scale'])
const skippedBlockTypes: ReadonlySet<string> = new Set(['message', 'step'])

const roundTo = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const percentOf = (count: number, total: number): number =>
  total === 0 ? 0 : roundTo((count / total) * 100, 2)

const sortedByCountDescending = <Item extends { count: number }>(items: Item[]): Item[] => {
  // The lib target is ES2022, which has no toSorted. The caller passes a fresh array.
  // oxlint-disable-next-line unicorn/no-array-sort
  return items.sort((first, second) => second.count - first.count)
}

const answersOf = (row: SubmissionRow): Map<string, string> => {
  const answers = new Map<string, string>()
  for (const entry of Array.isArray(row.submissionData) ? row.submissionData : []) {
    if (isString(entry?.field) && isString(entry.value) && !answers.has(entry.field)) {
      answers.set(entry.field, entry.value)
    }
  }
  return answers
}

const choicesOf = (block: FormBlock, raw: string): string[] => {
  if (block.blockType === 'multiSelect') {
    const list = parseChoiceList(raw) ?? [raw]
    return [...new Set(list.filter((value) => value.trim() !== ''))]
  }
  return raw.trim() === '' ? [] : [raw]
}

const summarizeChoice = (
  block: FormBlock & { name: string },
  label: string,
  answers: readonly Map<string, string>[],
  correctValues: readonly string[],
): ChoiceQuestionSummary => {
  const counts = new Map<string, number>()
  let answered = 0
  for (const row of answers) {
    const raw = row.get(block.name)
    const chosen = raw === undefined ? [] : choicesOf(block, raw)
    if (chosen.length === 0) {
      continue
    }
    answered += 1
    for (const value of chosen) {
      counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }

  const known = new Set<string>()
  const options: OptionCount[] = []
  for (const option of block.options ?? []) {
    if (typeof option?.value !== 'string' || known.has(option.value)) {
      continue
    }
    known.add(option.value)
    const count = counts.get(option.value) ?? 0
    options.push({
      correct: correctValues.includes(option.value),
      count,
      isRemoved: false,
      label: option.label?.trim() ? option.label : option.value,
      percent: percentOf(count, answered),
      value: option.value,
    })
  }
  const removed = sortedByCountDescending(
    [...counts.entries()]
      .filter(([value]) => !known.has(value))
      .map(([value, count]) => ({ count, value })),
  )
  for (const { count, value } of removed) {
    options.push({
      correct: false,
      count,
      isRemoved: true,
      label: value,
      percent: percentOf(count, answered),
      value,
    })
  }
  return { answered, field: block.name, kind: 'choice', label, options }
}

const summarizeNumber = (
  block: FormBlock & { name: string },
  label: string,
  answers: readonly Map<string, string>[],
): NumberQuestionSummary => {
  const values: number[] = []
  for (const row of answers) {
    const raw = row.get(block.name)
    const parsed = raw === undefined ? undefined : parseNumber(raw)
    if (parsed !== undefined) {
      values.push(parsed)
    }
  }
  if (values.length === 0) {
    return {
      answered: 0,
      average: null,
      field: block.name,
      kind: 'number',
      label,
      max: null,
      min: null,
    }
  }
  const sum = values.reduce((total, value) => total + value, 0)
  return {
    answered: values.length,
    average: roundTo(sum / values.length, 2),
    field: block.name,
    kind: 'number',
    label,
    max: Math.max(...values),
    min: Math.min(...values),
  }
}

const summarizeCheckbox = (
  block: FormBlock & { name: string },
  label: string,
  answers: readonly Map<string, string>[],
): CheckboxQuestionSummary => {
  let checked = 0
  let unchecked = 0
  for (const row of answers) {
    const raw = row.get(block.name)
    const parsed = raw === undefined ? undefined : parseBoolean(raw.trim())
    if (parsed === true) {
      checked += 1
    } else if (parsed === false) {
      unchecked += 1
    }
  }
  const answered = checked + unchecked
  return {
    answered,
    checked,
    checkedPercent: percentOf(checked, answered),
    field: block.name,
    kind: 'checkbox',
    label,
    unchecked,
    uncheckedPercent: percentOf(unchecked, answered),
  }
}

const summarizeText = (
  block: FormBlock & { name: string },
  label: string,
  answers: readonly Map<string, string>[],
): TextQuestionSummary => {
  let answered = 0
  const latest: string[] = []
  for (const row of answers) {
    const raw = row.get(block.name)
    if (raw === undefined || raw.trim() === '') {
      continue
    }
    answered += 1
    if (latest.length < latestAnswerCount) {
      latest.push(raw.slice(0, maxLatestAnswerLength))
    }
  }
  return { answered, field: block.name, kind: 'text', label, latest }
}

const summarizeTotals = (
  rows: readonly SubmissionRow[],
  formType: FormType | null | undefined,
): ResultsTotals => {
  const percentages: number[] = []
  let passed = 0
  let hasPassedValue = false
  const outcomes = new Map<string, number>()
  for (const row of rows) {
    const result = row.result
    if (!result) {
      continue
    }
    if (typeof result.percentage === 'number' && Number.isFinite(result.percentage)) {
      percentages.push(result.percentage)
    }
    if (typeof result.passed === 'boolean') {
      hasPassedValue = true
      passed += result.passed ? 1 : 0
    }
    const title = result.outcome?.title
    if (isString(title) && title.trim() !== '') {
      outcomes.set(title, (outcomes.get(title) ?? 0) + 1)
    }
  }
  const sum = percentages.reduce((total, value) => total + value, 0)
  return {
    averagePercentage: percentages.length === 0 ? null : roundTo(sum / percentages.length, 2),
    outcomes:
      formType === 'assessment'
        ? sortedByCountDescending(
            [...outcomes.entries()].map(([title, count]) => ({ count, title })),
          )
        : [],
    passed: formType === 'quiz' && hasPassedValue ? passed : null,
    scored: percentages.length,
    submissions: rows.length,
  }
}

/**
 * Totals and per-question counts over submission rows. Percentages are of the submissions that
 * answered the question. Pure: no I/O, no access checks.
 */
export const aggregateResults = (input: ResultsInput): ResultsSummary => {
  const answerKeys = readAnswerKeys(input.answerKeys)
  const answers = input.rows.map(answersOf)
  const questions: QuestionSummary[] = []
  const seen = new Set<string>()

  for (const block of input.blocks) {
    const name = block.name
    if (
      skippedBlockTypes.has(block.blockType) ||
      typeof name !== 'string' ||
      name === '' ||
      seen.has(name)
    ) {
      continue
    }
    seen.add(name)
    const named = { ...block, name }
    const label = block.label?.trim() ? block.label : name
    if (choiceBlockTypes.has(block.blockType)) {
      const correct = input.formType === 'quiz' ? (answerKeys.get(name)?.correct ?? []) : []
      questions.push(summarizeChoice(named, label, answers, correct))
    } else if (numberBlockTypes.has(block.blockType)) {
      questions.push(summarizeNumber(named, label, answers))
    } else if (block.blockType === 'checkbox') {
      questions.push(summarizeCheckbox(named, label, answers))
    } else {
      questions.push(summarizeText(named, label, answers))
    }
  }

  return { questions, totals: summarizeTotals(input.rows, input.formType) }
}
