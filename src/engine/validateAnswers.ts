import type { FormBlock, StoredAnswer } from '../types.js'

import {
  getScaleBounds,
  isBlank,
  isInputBlock,
  isString,
  optionValues,
  parseBoolean,
  parseChoiceList,
  parseNumber,
} from './answerValues.js'
import { resolveVisibility } from './conditions.js'

export const answerMessages = {
  chooseOne: 'Choose one of the options.',
  duplicate: 'This field was answered more than once.',
  invalidDate: 'Enter a valid date.',
  invalidEmail: 'Enter a valid email address.',
  invalidNumber: 'Enter a number.',
  invalidText: 'Enter text.',
  invalidBoolean: 'Must be true or false.',
  required: 'This field is required.',
  tooLong: 'This answer is too long.',
  unknownField: 'This form has no field with this name.',
} as const

export const scaleMessage = (min: number, max: number): string =>
  `Choose a whole number from ${min} to ${max}.`

export type AnswerError = {
  field: string
  message: string
}

export type ValidatedAnswers = {
  /** One error per field, in the order: unknown and repeated names first, then form order. */
  errors: AnswerError[]
  /** Normalised answers to visible fields, in form order, as stored: always strings. */
  answers: StoredAnswer[]
}

export type RawSubmissionEntry = {
  field?: unknown
  value?: unknown
}

type Checked = { blank: true } | { message: string } | { stored: string }

const maxEmailLength = 254
export const maxAnswerLength = 100_000
const forbiddenEmailCharacters = new Set([',', ';', '<', '>', '"', '(', ')'])

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isEmail = (text: string): boolean => {
  if (text.length > maxEmailLength) {
    return false
  }
  const at = text.indexOf('@')
  if (at < 1 || at !== text.lastIndexOf('@')) {
    return false
  }
  for (const character of text) {
    if (character.trim() === '' || forbiddenEmailCharacters.has(character)) {
      return false
    }
  }
  const domain = text.slice(at + 1)
  const dot = domain.lastIndexOf('.')
  return dot > 0 && dot < domain.length - 1
}

// Fixed-width groups only, so the match time is linear in the input length.
const isoDatePattern =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/

const isIsoDate = (text: string): boolean => {
  const match = isoDatePattern.exec(text)
  if (!match) {
    return false
  }
  const [year, month, day, hour, minute, second] = match.slice(1).map((part) => Number(part ?? 0))
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === (month ?? 1) - 1 &&
    date.getUTCDate() === day &&
    (hour ?? 0) < 24 &&
    (minute ?? 0) < 60 &&
    (second ?? 0) < 60
  )
}

const checkText = (value: unknown): Checked => {
  if (typeof value === 'string') {
    return { stored: value }
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return { stored: String(value) }
  }
  return { message: answerMessages.invalidText }
}

const checkChoice = (block: FormBlock, value: unknown): Checked => {
  const chosen = typeof value === 'number' ? String(value) : value
  if (typeof chosen !== 'string' || !optionValues(block).includes(chosen.trim())) {
    return { message: answerMessages.chooseOne }
  }
  return { stored: chosen.trim() }
}

const checkMultipleChoice = (block: FormBlock, value: unknown): Checked => {
  const list = parseChoiceList(value)
  const allowed = optionValues(block)
  if (!list || list.some((entry) => !allowed.includes(entry))) {
    return { message: answerMessages.chooseOne }
  }
  if (list.length === 0) {
    return { blank: true }
  }
  return { stored: JSON.stringify(allowed.filter((option) => list.includes(option))) }
}

const checkScale = (block: FormBlock, value: unknown): Checked => {
  const { max, min } = getScaleBounds(block)
  const parsed = parseNumber(value)
  if (parsed === undefined || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    return { message: scaleMessage(min, max) }
  }
  return { stored: String(parsed) }
}

const checkValue = (block: FormBlock, value: unknown): Checked => {
  if (block.blockType === 'checkbox') {
    const parsed = isBlank(value) ? false : parseBoolean(value)
    return parsed === undefined
      ? { message: answerMessages.invalidBoolean }
      : { stored: String(parsed) }
  }
  if (isBlank(value)) {
    return { blank: true }
  }
  switch (block.blockType) {
    case 'email': {
      const text = typeof value === 'string' ? value.trim() : ''
      return isEmail(text) ? { stored: text } : { message: answerMessages.invalidEmail }
    }
    case 'number': {
      const parsed = parseNumber(value)
      if (parsed === undefined) {
        return { message: answerMessages.invalidNumber }
      }
      return { stored: typeof value === 'string' ? value.trim() : String(parsed) }
    }
    case 'date': {
      const text = typeof value === 'string' ? value.trim() : ''
      return isIsoDate(text) ? { stored: text } : { message: answerMessages.invalidDate }
    }
    case 'select':
    case 'radio': {
      return checkChoice(block, value)
    }
    case 'multiSelect': {
      return checkMultipleChoice(block, value)
    }
    case 'scale': {
      return checkScale(block, value)
    }
    default: {
      return checkText(value)
    }
  }
}

const isTooLong = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return value.length > maxAnswerLength
  }
  if (!Array.isArray(value)) {
    return false
  }
  let size = 0
  for (const entry of value as unknown[]) {
    size += (typeof entry === 'string' ? entry.length : 0) + 1
    if (size > maxAnswerLength) {
      return true
    }
  }
  return false
}

const blankStoredValue = (block: FormBlock): string => {
  if (block.blockType === 'checkbox') {
    return 'false'
  }
  return block.blockType === 'multiSelect' ? '[]' : ''
}

/**
 * Checks submitted answers against a form's blocks. Runs unchanged on the server and in the
 * browser; it needs no answer keys.
 *
 * Answers to hidden fields are dropped. A field submitted blank and not required is kept as an
 * empty value (`'false'` for a checkbox, `'[]'` for a `multiSelect`); a field that was not
 * submitted is left out.
 */
export const validateAnswers = (args: {
  blocks: readonly FormBlock[]
  submissionData: unknown
}): ValidatedAnswers => {
  const { blocks, submissionData } = args
  const errors: AnswerError[] = []
  const answers: StoredAnswer[] = []

  if (!Array.isArray(submissionData)) {
    return {
      answers,
      errors: [{ field: 'submissionData', message: answerMessages.unknownField }],
    }
  }

  const inputBlocks = blocks.filter(isInputBlock)
  if (submissionData.length > inputBlocks.length) {
    return {
      answers,
      errors: [{ field: 'submissionData', message: answerMessages.unknownField }],
    }
  }

  const knownNames = new Set(inputBlocks.map((block) => block.name))
  const tooLong = new Set<string>()
  const submitted = new Map<string, unknown>()
  const repeated = new Set<string>()
  const rejected = new Set<string>()

  for (const entry of submissionData as unknown[]) {
    const row: RawSubmissionEntry = isRecord(entry) ? entry : {}
    const field = row.field
    if (!isString(field)) {
      if (!rejected.has('submissionData')) {
        rejected.add('submissionData')
        errors.push({ field: 'submissionData', message: answerMessages.unknownField })
      }
      continue
    }
    if (!knownNames.has(field)) {
      if (!rejected.has(field)) {
        rejected.add(field)
        errors.push({ field, message: answerMessages.unknownField })
      }
      continue
    }
    if (submitted.has(field)) {
      if (!repeated.has(field)) {
        repeated.add(field)
        errors.push({ field, message: answerMessages.duplicate })
      }
      continue
    }
    if (isTooLong(row.value)) {
      tooLong.add(field)
      errors.push({ field, message: answerMessages.tooLong })
      submitted.set(field, undefined)
      continue
    }
    submitted.set(field, row.value)
  }

  const checked = new Set<string>()
  for (const block of resolveVisibility(blocks, submitted).blocks) {
    if (
      !isInputBlock(block) ||
      repeated.has(block.name) ||
      tooLong.has(block.name) ||
      checked.has(block.name)
    ) {
      continue
    }
    checked.add(block.name)

    const result = checkValue(block, submitted.get(block.name))
    const mustBeAnswered = block.required === true && block.blockType !== 'payment'

    if ('message' in result) {
      errors.push({ field: block.name, message: result.message })
    } else if ('blank' in result || (block.blockType === 'checkbox' && result.stored === 'false')) {
      if (mustBeAnswered) {
        errors.push({ field: block.name, message: answerMessages.required })
      } else if (submitted.has(block.name)) {
        answers.push({ field: block.name, value: blankStoredValue(block) })
      }
    } else {
      answers.push({ field: block.name, value: result.stored })
    }
  }

  return { answers, errors }
}
