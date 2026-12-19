'use client'
import { useDocumentInfo, useField, useForm, useFormFields, useOperation } from '@payloadcms/ui'
import { useCallback, useEffect, useMemo } from 'react'

import type { GeneratedValueInput } from '../engine/generatedNames.js'
import { resolveGeneratedValue } from '../engine/generatedNames.js'
import type { AnswerKey, FormType } from '../types.js'
import { allFormTypes } from '../types.js'
import { readAnswerKeyList, sameAnswerKeys } from './answerKeyModel.js'
import type { BlockSummary } from './formBlocks.js'
import {
  answerKeysPath,
  blockIndexOf,
  parentPathOf,
  readBlocks,
  readText,
  sameBlocks,
} from './formBlocks.js'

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

export type GeneratedValueState = {
  errorMessage: string | undefined
  path: string
  showError: boolean
  value: string
}

type GeneratedValueSource = {
  fallback: string
  potentiallyStalePath: string
  readOnly: boolean | undefined
  /** The names or values to avoid. See `GeneratedValueInput.taken`. */
  takenValues: (blocks: BlockSummary[], path: string, isSaved: boolean) => string[]
}

const isFilled = (value: string): boolean => value.trim() !== ''

/** The names a block's name has to avoid: see `GeneratedValueInput.taken`. */
export const blockNamesToAvoid = (
  blocks: BlockSummary[],
  path: string,
  isSaved: boolean,
): string[] => {
  const index = blockIndexOf(path) ?? 0
  const earlier = blocks.slice(0, index)
  const names = isSaved
    ? earlier.filter((block) => block.isSaved)
    : [...earlier, ...blocks.slice(index + 1).filter((block) => block.isSaved)]
  return names.map((block) => block.name).filter(isFilled)
}

/** The values an option's value has to avoid, among the options of the same block. */
export const optionValuesToAvoid = (
  blocks: BlockSummary[],
  path: string,
  isSaved: boolean,
): string[] => {
  const optionIndex = Number(path.split('.')[3])
  const block = blocks[blockIndexOf(path) ?? -1]
  if (!block || !Number.isInteger(optionIndex)) {
    return []
  }
  const earlier = block.options.slice(0, optionIndex)
  const options = isSaved
    ? earlier.filter((option) => option.isSaved)
    : [...earlier, ...block.options.slice(optionIndex + 1).filter((option) => option.isSaved)]
  return options.map((option) => option.value).filter(isFilled)
}

/**
 * Keeps a generated name or option value in step with the label beside it, see
 * `resolveGeneratedValue`. It writes only when the value is not what it should be, so it never
 * loops, and never while the form loads or cannot be edited.
 */
export const useGeneratedValue = ({
  fallback,
  potentiallyStalePath,
  readOnly,
  takenValues,
}: GeneratedValueSource): GeneratedValueState => {
  const {
    disabled,
    errorMessage,
    formInitializing,
    initialValue,
    path,
    setValue,
    showError,
    value,
  } = useField<string>({ potentiallyStalePath })
  const label = useFormFields(([state]) => readText(state, `${parentPathOf(path)}.label`))
  const blocks = useFormBlocks()

  const current = typeof value === 'string' ? value : ''
  const isSaved = typeof initialValue === 'string' && initialValue !== ''
  const input: GeneratedValueInput = {
    fallback,
    isSaved,
    label,
    taken: takenValues(blocks, path, isSaved),
    value: current,
  }
  const target = resolveGeneratedValue(input)
  const canWrite = !formInitializing && !disabled && !readOnly

  useEffect(() => {
    if (canWrite && target !== current) {
      setValue(target)
    }
  }, [canWrite, current, setValue, target])

  return { errorMessage, path, showError, value: current }
}
