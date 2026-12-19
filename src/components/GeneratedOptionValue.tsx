'use client'
import type { TextFieldClientComponent } from 'payload'

import { optionValueFallback } from '../engine/generatedNames.js'
import { optionValuesToAvoid, useGeneratedValue } from './formHooks.js'

/**
 * The value of an option, which the editor never types. It follows the option's label until the
 * form is saved, then stays. Nothing is shown.
 */
export const GeneratedOptionValue: TextFieldClientComponent = ({ path, readOnly }) => {
  useGeneratedValue({
    fallback: optionValueFallback,
    potentiallyStalePath: path,
    readOnly,
    takenValues: optionValuesToAvoid,
  })
  return null
}
