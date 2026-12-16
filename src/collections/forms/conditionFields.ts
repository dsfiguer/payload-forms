import type { Block, Field } from 'payload'

import { componentPaths } from '../../components/componentPaths.js'
import { validateConditionField } from './validators.js'

const showIfField: Field = {
  name: 'showIf',
  type: 'array',
  admin: {
    description:
      'Show this only when the conditions below are met. A condition can use an earlier field.',
    initCollapsed: true,
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'field',
          type: 'text',
          admin: { components: { Field: componentPaths.conditionField }, width: '34%' },
          label: 'Field',
          required: true,
          validate: validateConditionField,
        },
        {
          name: 'operator',
          type: 'select',
          admin: { width: '33%' },
          defaultValue: 'equals',
          label: 'Operator',
          options: [
            { label: 'Equals', value: 'equals' },
            { label: 'Does Not Equal', value: 'notEquals' },
            { label: 'Contains', value: 'contains' },
            { label: 'Greater Than', value: 'greaterThan' },
            { label: 'Less Than', value: 'lessThan' },
            { label: 'Is Answered', value: 'isAnswered' },
            { label: 'Is Not Answered', value: 'isNotAnswered' },
          ],
          required: true,
        },
        {
          name: 'value',
          type: 'text',
          admin: {
            components: { Field: componentPaths.conditionValue },
            condition: (_, siblingData: { operator?: string }) =>
              siblingData?.operator !== 'isAnswered' && siblingData?.operator !== 'isNotAnswered',
            width: '33%',
          },
          label: 'Value',
        },
      ],
    },
  ],
  label: 'Show only if',
  labels: { plural: 'Conditions', singular: 'Condition' },
}

const showIfMatchField: Field = {
  name: 'showIfMatch',
  type: 'select',
  admin: {
    condition: (_, siblingData: { showIf?: unknown[] }) =>
      Array.isArray(siblingData?.showIf) && siblingData.showIf.length > 1,
  },
  defaultValue: 'all',
  label: 'Conditions must match',
  options: [
    { label: 'All of them', value: 'all' },
    { label: 'Any of them', value: 'any' },
  ],
}

const containsFieldNamed = (fields: readonly Field[], name: string): boolean =>
  fields.some((field) => {
    if ('name' in field && field.name === name) {
      return true
    }
    return 'fields' in field && !('name' in field) ? containsFieldNamed(field.fields, name) : false
  })

/**
 * Adds `showIf` and `showIfMatch` to a block that does not have them. Returns a new block.
 */
export const withConditionFields = (block: Block): Block => {
  const missing = [
    ...(containsFieldNamed(block.fields, 'showIf') ? [] : [showIfField]),
    ...(containsFieldNamed(block.fields, 'showIfMatch') ? [] : [showIfMatchField]),
  ]
  return missing.length === 0 ? block : { ...block, fields: [...block.fields, ...missing] }
}
