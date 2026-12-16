import type { JSONField, JSONFieldValidation } from 'payload'
import { json } from 'payload/shared'

import { optionValues, isInputBlock } from '../../engine/answerValues.js'
import { readAnswerKeys } from '../../engine/scoreAnswers.js'
import { isAdminUser } from '../access.js'
import { blocksOf, isRecord, messages } from './validators.js'

const choiceBlockTypes: ReadonlySet<string> = new Set(['multiSelect', 'radio', 'select'])
const singleChoiceBlockTypes: ReadonlySet<string> = new Set(['radio', 'select'])

export const answerKeysSchema: JSONField['jsonSchema'] = {
  fileMatch: ['a://b/answer-keys.json'],
  schema: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        correct: { type: 'array', items: { type: 'string' } },
        field: { type: 'string' },
        optionPoints: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              points: { type: 'number' },
              value: { type: 'string' },
            },
            required: ['value', 'points'],
          },
        },
        points: { type: 'number', minimum: 0 },
      },
      required: ['field'],
    },
  },
  uri: 'a://b/answer-keys.json',
}

/**
 * A quiz needs one correct answer, and `radio` and `select` allow only one. Entries that name a
 * missing field, or a correct value that is no longer an option, are ignored.
 */
export const validateAnswerKeys: JSONFieldValidation = (value, options) => {
  const base = json(value, options)
  if (base !== true) {
    return base
  }
  const formType = isRecord(options.data) ? options.data.formType : undefined
  if (formType !== 'quiz') {
    return true
  }

  const keys = readAnswerKeys(value)
  let hasCorrectAnswer = false
  for (const block of blocksOf(options.data)) {
    if (!isInputBlock(block) || !choiceBlockTypes.has(block.blockType)) {
      continue
    }
    const allowed = optionValues(block)
    const correct = (keys.get(block.name)?.correct ?? []).filter((entry) => allowed.includes(entry))
    if (correct.length > 0) {
      hasCorrectAnswer = true
    }
    if (correct.length > 1 && singleChoiceBlockTypes.has(block.blockType)) {
      return messages.singleCorrectAnswer
    }
  }
  return hasCorrectAnswer ? true : messages.noCorrectAnswer
}

export const answerKeysField: JSONField = {
  name: 'answerKeys',
  type: 'json',
  access: {
    create: isAdminUser,
    read: isAdminUser,
    update: isAdminUser,
  },
  admin: {
    description: 'Correct answers and points. Edited beside each option.',
    disableListColumn: true,
    disableListFilter: true,
    hidden: true,
  },
  jsonSchema: answerKeysSchema,
  validate: validateAnswerKeys,
}
