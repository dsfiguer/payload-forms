'use client'
import { TextField, useFormFields } from '@payloadcms/ui'
import type { TextFieldClientProps } from 'payload'
import type { ReactElement } from 'react'

import { parentPathOf, readText } from './formBlocks.js'
import { useCurrentPath, useFormBlocks } from './formHooks.js'

import styles from './AnswerKeyControls.module.css'

/**
 * The "Value" of a payment price condition. A static value is typed in. "Value of field" uses
 * the field chosen above, which must be a number field, so nothing is typed in that case.
 */
export const PaymentValueForOperator = (props: TextFieldClientProps): ReactElement | null => {
  const { field } = props
  const path = useCurrentPath(props.path)
  const blocks = useFormBlocks()
  const conditionPath = parentPathOf(path)
  const valueType = useFormFields(([state]) => readText(state, `${conditionPath}.valueType`))
  const fieldToUse = useFormFields(([state]) => readText(state, `${conditionPath}.fieldToUse`))

  if (valueType !== 'valueOfField') {
    return <TextField {...props} />
  }

  const source = blocks.find((block) => block.name === fieldToUse)
  if (source?.blockType === 'number') {
    return null
  }

  const label = typeof field.label === 'string' ? field.label : 'Value'
  return (
    <div className="field-type">
      <span className="field-label">{label}</span>
      <p className={styles.hint}>
        {fieldToUse === ''
          ? 'Choose a number field above. Its value is used.'
          : 'The selected field must be a number field.'}
      </p>
    </div>
  )
}
