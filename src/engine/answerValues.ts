import type { AnswerValues, FormBlock, StoredAnswer } from '../types.js'

const nonInputBlockTypes: ReadonlySet<string> = new Set(['message', 'step'])

const maxChoiceListLength = 20_000
const maxNumberLength = 64

// No nested or overlapping quantifiers: the match time is linear in the input length.
const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

const defaultScaleMinimum = 1
const defaultScaleMaximum = 5

export const isString = (value: unknown): value is string => typeof value === 'string'

export const isInputBlock = (block: FormBlock): block is { name: string } & FormBlock =>
  !nonInputBlockTypes.has(block.blockType) && typeof block.name === 'string' && block.name !== ''

export const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0)

export const parseNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined
  }
  if (typeof value !== 'string') {
    return undefined
  }
  const text = value.trim()
  if (text.length > maxNumberLength || !numberPattern.test(text)) {
    return undefined
  }
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : undefined
}

export const parseBoolean = (value: unknown): boolean | undefined => {
  if (typeof value === 'boolean') {
    return value
  }
  if (value === 'true') {
    return true
  }
  if (value === 'false') {
    return false
  }
  return undefined
}

/**
 * Reads a `multiSelect` answer: an array of strings, or a JSON array string of strings.
 * Returns undefined when the value is neither.
 */
export const parseChoiceList = (value: unknown): string[] | undefined => {
  if (Array.isArray(value)) {
    return value.every(isString) ? [...value] : undefined
  }
  if (typeof value !== 'string') {
    return undefined
  }
  const text = value.trim()
  if (text === '') {
    return []
  }
  if (text.length > maxChoiceListLength || !text.startsWith('[')) {
    return undefined
  }
  try {
    const parsed: unknown = JSON.parse(text)
    return Array.isArray(parsed) && parsed.every(isString) ? parsed : undefined
  } catch {
    return undefined
  }
}

export const getScaleBounds = (block: FormBlock): { max: number; min: number } => ({
  max: typeof block.max === 'number' && Number.isFinite(block.max) ? block.max : defaultScaleMaximum,
  min: typeof block.min === 'number' && Number.isFinite(block.min) ? block.min : defaultScaleMinimum,
})

/**
 * The answer as conditions and scoring compare it: a trimmed string, a list of strings for
 * `multiSelect`, or undefined when the field counts as not answered. An unchecked checkbox is
 * not answered.
 */
export const comparableAnswer = (block: FormBlock, value: unknown): string | string[] | undefined => {
  if (block.blockType === 'checkbox') {
    return parseBoolean(value) === true ? 'true' : undefined
  }
  if (block.blockType === 'multiSelect') {
    const list = parseChoiceList(value)
    return list && list.length > 0 ? list : undefined
  }
  if (typeof value === 'string') {
    const text = value.trim()
    return text === '' ? undefined : text
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : undefined
  }
  if (typeof value === 'boolean') {
    return String(value)
  }
  return undefined
}

export const valuesFromAnswers = (answers: readonly StoredAnswer[]): AnswerValues => {
  const values = new Map<string, unknown>()
  for (const { field, value } of answers) {
    if (!values.has(field)) {
      values.set(field, value)
    }
  }
  return values
}

export const optionValues = (block: FormBlock): string[] =>
  (Array.isArray(block.options) ? block.options : [])
    .map((option) => (typeof option?.value === 'string' ? option.value : undefined))
    .filter(isString)
