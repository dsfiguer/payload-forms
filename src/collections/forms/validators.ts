import type { NumberFieldSingleValidation, TextFieldSingleValidation } from 'payload'
import { number, text } from 'payload/shared'

import { isInputBlock } from '../../engine/answerValues.js'
import type { FormBlock } from '../../types.js'

export const messages = {
  conditionFieldOrder: 'Pick a field that comes before this one.',
  duplicateName: 'Another field already uses this name.',
  duplicateOption: 'Another option already uses this value.',
  duplicateOutcome: 'Another outcome already starts at this score.',
  enterLabel: 'Enter a label.',
  noCorrectAnswer: 'Mark a correct answer on at least one question.',
  scaleRange: 'Maximum must be greater than minimum, by at most 20.',
  scaleWholeNumbers: 'Use whole numbers for the minimum and maximum.',
  singleCorrectAnswer: 'Mark only one correct answer.',
} as const

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const isFormBlock = (value: unknown): value is FormBlock =>
  isRecord(value) && typeof value.blockType === 'string'

export const blocksOf = (data: unknown): FormBlock[] => {
  const blocks = isRecord(data) ? data.fields : undefined
  return Array.isArray(blocks) ? (blocks as unknown[]).filter(isFormBlock) : []
}

const sameRow = (row: unknown, candidate: unknown): boolean => {
  if (row === candidate) {
    return true
  }
  return (
    isRecord(row) &&
    isRecord(candidate) &&
    typeof row.id === 'string' &&
    row.id !== '' &&
    row.id === candidate.id
  )
}

/**
 * Field validation in the admin gets no `path`, so a block is found by its id (or identity)
 * inside the form's `fields` list.
 */
export const indexOfBlock = (data: unknown, block: unknown): number =>
  blocksOf(data).findIndex((candidate) => sameRow(candidate, block))

export const findBlockHolding = (
  data: unknown,
  listName: string,
  row: unknown,
): FormBlock | undefined =>
  blocksOf(data).find((block) => {
    const rows = (block as Record<string, unknown>)[listName]
    return Array.isArray(rows) && (rows as unknown[]).some((candidate) => sameRow(candidate, row))
  })

export const inputNames = (data: unknown): string[] =>
  blocksOf(data)
    .filter(isInputBlock)
    .map((block) => block.name)

export const validateFieldName: TextFieldSingleValidation = (value, options) => {
  const base = text(value, options)
  if (base !== true || typeof value !== 'string') {
    return base
  }
  const uses = inputNames(options.data).filter((name) => name === value).length
  return uses > 1 ? messages.duplicateName : true
}

export const validateBlockLabel: TextFieldSingleValidation = (value, options) => {
  const base = text(value, options)
  if (base !== true) {
    return base
  }
  const sibling: unknown = options.siblingData
  const hasName =
    isRecord(sibling) && typeof sibling.name === 'string' && sibling.name.trim() !== ''
  const hasLabel = typeof value === 'string' && value.trim() !== ''
  return hasLabel || hasName ? true : messages.enterLabel
}

export const validateOptionValue: TextFieldSingleValidation = (value, options) => {
  const base = text(value, options)
  if (base !== true || typeof value !== 'string') {
    return base
  }
  const block =
    isRecord(options.blockData) && Array.isArray(options.blockData.options)
      ? options.blockData
      : findBlockHolding(options.data, 'options', options.siblingData)
  const rows: unknown[] = Array.isArray(block?.options) ? (block.options as unknown[]) : []
  const uses = rows.filter((row) => isRecord(row) && row.value === value).length
  return uses > 1 ? messages.duplicateOption : true
}

export const validateConditionField: TextFieldSingleValidation = (value, options) => {
  const base = text(value, options)
  if (base !== true || typeof value !== 'string') {
    return base
  }
  const block =
    isRecord(options.blockData) && 'blockType' in options.blockData
      ? options.blockData
      : findBlockHolding(options.data, 'showIf', options.siblingData)
  const position = indexOfBlock(options.data, block)
  if (position < 0) {
    return true
  }
  const earlierNames = inputNames({ fields: blocksOf(options.data).slice(0, position) })
  return earlierNames.includes(value) ? true : messages.conditionFieldOrder
}

export const validateOutcomeScore: NumberFieldSingleValidation = (value, options) => {
  const base = number(value, options)
  if (base !== true || typeof value !== 'number') {
    return base
  }
  const outcomes =
    isRecord(options.data) && Array.isArray(options.data.outcomes)
      ? (options.data.outcomes as unknown[])
      : []
  const uses = outcomes.filter((row) => isRecord(row) && row.fromScore === value).length
  return uses > 1 ? messages.duplicateOutcome : true
}

const maximumScaleSpan = 20

export const validateScaleMinimum: NumberFieldSingleValidation = (value, options) => {
  const base = number(value, options)
  if (base !== true || typeof value !== 'number') {
    return base
  }
  return Number.isInteger(value) ? true : messages.scaleWholeNumbers
}

export const validateScaleMaximum: NumberFieldSingleValidation = (value, options) => {
  const base = number(value, options)
  if (base !== true || typeof value !== 'number') {
    return base
  }
  if (!Number.isInteger(value)) {
    return messages.scaleWholeNumbers
  }
  const sibling: unknown = options.siblingData
  const minimum =
    isRecord(sibling) && typeof sibling.min === 'number' && Number.isFinite(sibling.min)
      ? sibling.min
      : 1
  return value > minimum && value - minimum <= maximumScaleSpan ? true : messages.scaleRange
}
