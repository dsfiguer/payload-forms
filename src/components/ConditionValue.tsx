'use client'
import { SelectField, TextField, useFormFields } from '@payloadcms/ui'
import type { OptionObject, TextFieldClientProps } from 'payload'
import type { ReactElement } from 'react'

import { blockIndexOf, parentPathOf, readText } from './formBlocks.js'
import type { BlockSummary } from './formBlocks.js'
import { useCurrentPath, useFormBlocks } from './formHooks.js'

const operatorsWithoutValue: ReadonlySet<string> = new Set(['isAnswered', 'isNotAnswered'])
const operatorsOnOptions: ReadonlySet<string> = new Set(['contains', 'equals', 'notEquals'])
const blockTypesWithOptions: ReadonlySet<string> = new Set(['multiSelect', 'radio', 'select'])

const checkedOption: OptionObject = { label: 'Checked', value: 'true' }

const optionsOf = (block: BlockSummary): OptionObject[] | undefined => {
  if (block.blockType === 'checkbox') {
    return [checkedOption]
  }
  if (!blockTypesWithOptions.has(block.blockType)) {
    return undefined
  }
  return block.options
    .filter((option) => option.value !== '')
    .map((option) => ({
      label: option.label.trim() === '' ? option.value : option.label,
      value: option.value,
    }))
}

/**
 * The "Value" of a condition: a dropdown of the options when the field it tests has options,
 * a text input otherwise, nothing when the operator needs no value.
 */
export const ConditionValue = (props: TextFieldClientProps): ReactElement | null => {
  const { field, forceRender, permissions, readOnly, schemaPath } = props
  const path = useCurrentPath(props.path)
  const blocks = useFormBlocks()
  const conditionPath = parentPathOf(path)
  const operator = useFormFields(([state]) => readText(state, `${conditionPath}.operator`))
  const sourceName = useFormFields(([state]) => readText(state, `${conditionPath}.field`))
  const stored = useFormFields(([state]) => readText(state, path))

  if (operatorsWithoutValue.has(operator)) {
    return null
  }

  const index = blockIndexOf(path)
  const source =
    index === undefined || sourceName === ''
      ? undefined
      : blocks.find((block, position) => position < index && block.name === sourceName)
  const sourceOptions = source && operatorsOnOptions.has(operator) ? optionsOf(source) : undefined

  if (!sourceOptions) {
    return <TextField {...props} />
  }

  const options = [...sourceOptions]
  if (stored !== '' && !options.some((option) => option.value === stored)) {
    options.push({ label: `${stored} (no longer an option)`, value: stored })
  }

  return (
    <SelectField
      field={{
        ...field,
        type: 'select',
        admin: {
          ...field.admin,
          isClearable: true,
          isSortable: false,
          placeholder: 'Select a value',
        },
        options,
      }}
      forceRender={forceRender}
      path={path}
      permissions={permissions}
      readOnly={readOnly}
      schemaPath={schemaPath}
    />
  )
}
