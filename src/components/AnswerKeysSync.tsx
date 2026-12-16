'use client'
import { useFormFields, useFormInitializing, useFormSubmitted } from '@payloadcms/ui'
import type { UIFieldClientComponent } from 'payload'
import { useEffect, useRef } from 'react'

import { answerKeysPath } from './formBlocks.js'
import { useAnswerKeyAccess, useAnswerKeyStore, useFormBlocks } from './formHooks.js'
import type { TrackedBlock } from './syncAnswerKeys.js'
import { structureSignature, syncAnswerKeys, withLastFilledNames } from './syncAnswerKeys.js'

import styles from './AnswerKeyControls.module.css'

/**
 * Keeps `answerKeys` in step with the questions: a renamed question or option value keeps its
 * key, and keys of removed questions and options are dropped. It writes only after the questions
 * change, never while a form loads. It also shows the error of `answerKeys`, which has no input
 * of its own, after a failed save.
 */
export const AnswerKeysSync: UIFieldClientComponent = ({ readOnly }) => {
  const blocks = useFormBlocks()
  const isInitializing = useFormInitializing()
  const { canEdit, canView } = useAnswerKeyAccess(readOnly)
  const isSubmitted = useFormSubmitted()
  const errorMessage = useFormFields(([state]) => {
    const field = state[answerKeysPath]
    return field?.valid === false && typeof field.errorMessage === 'string'
      ? field.errorMessage
      : undefined
  })
  const { update } = useAnswerKeyStore()
  const lastSeen = useRef<TrackedBlock[] | undefined>(undefined)

  useEffect(() => {
    if (isInitializing || !canEdit) {
      return
    }
    const previous = lastSeen.current
    const current = previous ? withLastFilledNames(blocks, previous) : blocks
    lastSeen.current = current
    if (!previous || structureSignature(previous) === structureSignature(current)) {
      return
    }

    update((entries) => syncAnswerKeys(entries, previous, current))
  }, [blocks, canEdit, isInitializing, update])

  return canView && isSubmitted && errorMessage ? (
    <p className={styles.error} role="alert">
      {errorMessage}
    </p>
  ) : null
}
