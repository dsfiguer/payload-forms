'use client'
import { SelectField, useFormFields } from '@payloadcms/ui'
import type { OptionObject, SelectFieldClientProps } from 'payload'
import type { ReactElement } from 'react'

import { blockIndexOf, describeBlock, earlierNamedBlocks, readText } from './formBlocks.js'
import { useCurrentPath, useFormBlocks } from './formHooks.js'

/**
 * The "Field" of a condition: a list of the named fields that come before this one. A stored name
 * that is not in the list stays, marked, so the editor sees what is wrong.
 */
export const ConditionField = (props: SelectFieldClientProps): ReactElement => {
  const { field } = props
  const path = useCurrentPath(props.path)
  const blocks = useFormBlocks()
  const stored = useFormFields(([state]) => readText(state, path))

  const index = blockIndexOf(path)
  const options: OptionObject[] = (
    index === undefined ? [] : earlierNamedBlocks(blocks, index)
  ).map((block) => ({ label: describeBlock(block), value: block.name }))
  if (stored !== '' && !options.some((option) => option.value === stored)) {
    options.push({ label: `${stored} (not an earlier field)`, value: stored })
  }

  return (
    <SelectField
      {...props}
      field={{
        ...field,
        admin: {
          ...field.admin,
          isClearable: false,
          isSortable: false,
          placeholder: 'Select a field',
        },
        options,
      }}
    />
  )
}
