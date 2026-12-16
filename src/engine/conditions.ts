import type { AnswerValues, Condition, FormBlock } from '../types.js'

import { comparableAnswer, isInputBlock, parseNumber } from './answerValues.js'

export type FormStep = {
  blocks: FormBlock[]
  description: null | string
  id: null | string
  /** Position among the visible steps. */
  index: number
  title: null | string
}

export type FormVisibility = {
  /** Visible blocks of every step, in order, without `step` blocks. */
  blocks: FormBlock[]
  /** Visible steps only. A step with no visible block is left out. */
  steps: FormStep[]
}

type ComparableAnswers = ReadonlyMap<string, string | string[]>

const isEqualTo = (answer: string | string[], expected: string): boolean =>
  typeof answer === 'string' ? answer === expected : answer.length === 1 && answer[0] === expected

const conditionMatches = (condition: Condition, answers: ComparableAnswers): boolean => {
  if (typeof condition?.field !== 'string') {
    return false
  }
  const answer = answers.get(condition.field)
  const expected = condition.value ?? ''
  switch (condition.operator) {
    case 'contains': {
      return answer !== undefined && answer.includes(expected)
    }
    case 'equals': {
      return answer !== undefined && isEqualTo(answer, expected)
    }
    case 'greaterThan':
    case 'lessThan': {
      const actualNumber = typeof answer === 'string' ? parseNumber(answer) : undefined
      const expectedNumber = parseNumber(expected)
      if (actualNumber === undefined || expectedNumber === undefined) {
        return false
      }
      return condition.operator === 'greaterThan'
        ? actualNumber > expectedNumber
        : actualNumber < expectedNumber
    }
    case 'isAnswered': {
      return answer !== undefined
    }
    case 'isNotAnswered': {
      return answer === undefined
    }
    case 'notEquals': {
      return answer === undefined || !isEqualTo(answer, expected)
    }
    default: {
      return false
    }
  }
}

const isShown = (block: FormBlock, answers: ComparableAnswers): boolean => {
  const conditions = block.showIf
  if (!Array.isArray(conditions) || conditions.length === 0) {
    return true
  }
  const matches = (condition: Condition): boolean => conditionMatches(condition, answers)
  return block.showIfMatch === 'any' ? conditions.some(matches) : conditions.every(matches)
}

/**
 * Works out which blocks and steps are visible for the given values. Blocks are read in order and
 * a condition sees only the answers of earlier visible fields, so a hidden, unknown or later field
 * counts as not answered. A hidden `step` block hides every block up to the next `step`.
 * Blocks before the first `step` block form the first step.
 */
export const resolveVisibility = (
  blocks: readonly FormBlock[],
  values: AnswerValues,
): FormVisibility => {
  const answers = new Map<string, string | string[]>()
  const steps: FormStep[] = []
  const visibleBlocks: FormBlock[] = []
  let current: FormStep = { id: null, blocks: [], description: null, index: 0, title: null }
  let stepIsVisible = true

  const closeCurrentStep = (): void => {
    if (current.blocks.length > 0) {
      steps.push({ ...current, index: steps.length })
    }
  }

  for (const block of blocks) {
    if (block.blockType === 'step') {
      closeCurrentStep()
      stepIsVisible = isShown(block, answers)
      current = {
        id: block.id ?? null,
        blocks: [],
        description: block.description ?? null,
        index: 0,
        title: block.title ?? null,
      }
      continue
    }
    if (!stepIsVisible || !isShown(block, answers)) {
      continue
    }
    current.blocks.push(block)
    visibleBlocks.push(block)
    if (isInputBlock(block) && !answers.has(block.name)) {
      const answer = comparableAnswer(block, values.get(block.name))
      if (answer !== undefined) {
        answers.set(block.name, answer)
      }
    }
  }
  closeCurrentStep()

  return { blocks: visibleBlocks, steps }
}

export const getVisibleBlocks = (blocks: readonly FormBlock[], values: AnswerValues): FormBlock[] =>
  resolveVisibility(blocks, values).blocks

export const getSteps = (blocks: readonly FormBlock[], values: AnswerValues): FormStep[] =>
  resolveVisibility(blocks, values).steps
