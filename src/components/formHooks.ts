'use client'
import { useDocumentInfo, useField, useForm, useFormFields, useOperation } from '@payloadcms/ui'
import { useCallback, useMemo } from 'react'

import type { AnswerKey, FormType } from '../types.js'
import { allFormTypes } from '../types.js'
import { readAnswerKeyList, sameAnswerKeys } from './answerKeyModel.js'
import type { BlockSummary } from './formBlocks.js'
import { answerKeysPath, readBlocks, sameBlocks } from './formBlocks.js'

type PendingWrite = {
  base: unknown
  next: AnswerKey[]
}

// Several controls can change in one tick, before React has rendered the first change. A later
// control must build on the earlier write, so the last write is remembered until the stored value
// moves on. Keyed by the form's dispatch function, which is stable for one form.
const pendingWrites = new WeakMap<object, PendingWrite>()

type BlocksCache = {
  blocks: BlockSummary[]
  state: unknown
}

// Every control that lists the form's questions asks for the blocks on each keystroke. Reading
// them once per form state, and handing out the same array while nothing about them changed,
// keeps the cost at one pass per change and spares the controls a render. Keyed by the form's
// dispatch function, which is stable for one form.
const blocksCaches = new WeakMap<object, BlocksCache>()

/**
 * The blocks of the form being edited. The array keeps its identity until a name, label, option
 * or row changes, so a component using it does not render on every keystroke elsewhere.
 */
export const useFormBlocks = (): BlockSummary[] =>
  useFormFields(([state, dispatch]) => {
    const cached = blocksCaches.get(dispatch)
    if (cached?.state === state) {
      return cached.blocks
    }
    const blocks = readBlocks(state)
    const kept = cached && sameBlocks(cached.blocks, blocks) ? cached.blocks : blocks
    blocksCaches.set(dispatch, { blocks: kept, state })
    return kept
  })

/**
 * The path of the field this component renders, right after a row has moved. The `path` prop is
 * rendered on the server and stays stale until the server answers.
 */
export const useCurrentPath = (potentiallyStalePath: string): string =>
  useField({ potentiallyStalePath }).path

export const useFormType = (): FormType | undefined =>
  useFormFields(([state]) => {
    const value = state.formType?.value
    return allFormTypes.find((formType) => formType === value)
  })

export type AnswerKeyAccess = {
  /** The user may change `answerKeys` and the form is not read-only. */
  canEdit: boolean
  /** The user may read `answerKeys`. Without it the controls are not shown at all. */
  canView: boolean
}

const isGranted = (permissions: Record<string, unknown>, action: string): boolean =>
  permissions[action] === true

export const useAnswerKeyAccess = (readOnly?: boolean): AnswerKeyAccess => {
  const { docPermissions } = useDocumentInfo()
  const operation = useOperation()
  const { disabled } = useForm()
  const isPresent = useFormFields(([state]) => state[answerKeysPath] !== undefined)

  if (!isPresent) {
    return { canEdit: false, canView: false }
  }
  const fields = docPermissions?.fields
  let isPermitted = true
  if (fields !== undefined && fields !== true) {
    const own = fields[answerKeysPath]
    const action = operation === 'create' ? 'create' : 'update'
    isPermitted = own === true || (typeof own === 'object' && isGranted(own, action))
  }
  return { canEdit: isPermitted && !readOnly && !disabled, canView: true }
}

export type AnswerKeyStore = {
  entries: AnswerKey[]
  /** Builds the new list from the latest one, including writes not yet rendered. */
  update: (change: (current: AnswerKey[]) => AnswerKey[]) => void
}

export const useAnswerKeyStore = (): AnswerKeyStore => {
  const { dispatchFields, getField, setModified } = useForm()
  const stored = useFormFields(([state]) => state[answerKeysPath]?.value)
  const entries = useMemo(() => readAnswerKeyList(stored), [stored])

  const update = useCallback(
    (change: (current: AnswerKey[]) => AnswerKey[]) => {
      const base = getField(answerKeysPath)?.value
      const pending = pendingWrites.get(dispatchFields)
      const current = readAnswerKeyList(pending && pending.base === base ? pending.next : base)
      const next = change(current)
      if (sameAnswerKeys(next, current)) {
        return
      }
      pendingWrites.set(dispatchFields, { base, next })
      dispatchFields({ type: 'UPDATE', path: answerKeysPath, value: next })
      setModified(true)
    },
    [dispatchFields, getField, setModified],
  )

  return { entries, update }
}
