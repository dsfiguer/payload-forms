'use client'
import { SelectField, useFormFields } from '@payloadcms/ui'
import type { OptionObject, SelectFieldClientProps } from 'payload'
import type { ReactElement } from 'react'

import { describeBlock, isNamedInputBlock, readText } from './formBlocks.js'
import { useCurrentPath, useFormBlocks } from './formHooks.js'

/**
 * The "Field to use" of a payment price condition: a list of the form's named fields, other
 * payment fields excluded. A stored name that is not in the list stays, marked.
 */
export const PaymentFieldToUse = (props: SelectFieldClientProps): ReactElement => {
  const { field } = props
  const path = useCurrentPath(props.path)
  const blocks = useFormBlocks()
  const stored = useFormFields(([state]) => readText(state, path))

  const options: OptionObject[] = blocks
    .filter((block) => isNamedInputBlock(block) && block.blockType !== 'payment')
    .map((block) => ({ label: describeBlock(block), value: block.name }))
  if (stored !== '' && !options.some((option) => option.value === stored)) {
    options.push({ label: `${stored} (no field with this name)`, value: stored })
  }

  return <SelectField {...props} field={{ ...field, options }} />
}
