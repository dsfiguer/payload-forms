'use client'
import type { TextFieldClientComponent } from 'payload'

import { fieldNameFallback } from '../engine/generatedNames.js'
import { blockNamesToAvoid, useGeneratedValue } from './formHooks.js'

import styles from './GeneratedName.module.css'

/**
 * The name of a field, which the editor never types. It follows the label until the form is
 * saved, then stays. Shown read-only, with the token to use in emails.
 */
export const GeneratedName: TextFieldClientComponent = ({ path, readOnly }) => {
  const { errorMessage, showError, value } = useGeneratedValue({
    fallback: fieldNameFallback,
    potentiallyStalePath: path,
    readOnly,
    takenValues: blockNamesToAvoid,
  })

  if (value === '') {
    return null
  }
  return (
    <div className={styles.name}>
      <p className={styles.hint}>
        Name: <code>{value}</code>. Use <code>{`{{${value}}}`}</code> in emails.
      </p>
      {showError && errorMessage ? (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}
