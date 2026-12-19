import { useCallback, useId, useMemo, useRef, useState } from 'react'

import { isInputBlock, parseBoolean, parseChoiceList } from '../engine/answerValues.js'
import type { FormStep } from '../engine/conditions.js'
import { resolveVisibility } from '../engine/conditions.js'
import { validateAnswers } from '../engine/validateAnswers.js'
import type { AnswerValue, Form, FormBlock, FormSubmission, SubmissionValue } from '../types.js'
import { buildFieldProps } from './fieldProps.js'
import type { FieldProps } from './fieldProps.js'

export type FormSessionForm = Pick<Form, 'fields' | 'id'>

export type FormSessionStatus = 'failed' | 'idle' | 'submitted' | 'submitting'

/** Answers by field name. Has no prototype, so any field name is safe to read. */
export type FormSessionValues = Readonly<Record<string, AnswerValue>>

/** Messages by field name. Has no prototype, so any field name is safe to read. */
export type FormSessionErrors = Readonly<Record<string, string>>

export type UseFormSessionArgs = {
  /** Where the Payload REST API is served. Default `/api`. */
  apiRoute?: string
  /** The form as read over the API or the Local API. */
  form: FormSessionForm
  /** Answers to start with. They win over each block's `defaultValue`. Unknown names are ignored. */
  initialValues?: Readonly<Record<string, unknown>>
  /** Slug of the submissions collection. Default `form-submissions`. */
  submissionsSlug?: string
}

export type FormSession = {
  /** Message by field. A failure that belongs to no field is in `formError`. */
  errors: FormSessionErrors
  /** Set when a submit failed for no field: network, 503, or an unknown path. */
  formError: null | string
  /** Moves to the previous step. Returns whether it moved. */
  back: () => boolean
  /**
   * What it takes to render one visible block with your own markup. Null for a block with no name
   * that is not a `message`. Ids are unique per hook instance. Changes when an answer or an error
   * does, so call it while rendering.
   */
  getFieldProps: (block: FormBlock) => FieldProps | null
  isFirstStep: boolean
  isLastStep: boolean
  /** Moves to the next step when the current one is valid. Returns whether it moved. */
  next: () => boolean
  setValue: (name: string, value: AnswerValue) => void
  status: FormSessionStatus
  /** The visible step the respondent is on. Undefined when no step is visible. */
  step: FormStep | undefined
  stepIndex: number
  /** Visible steps only. */
  steps: FormStep[]
  /** Validates every visible field, then sends. Returns the submission, or null on failure. */
  submit: () => Promise<FormSubmission | null>
  /** The created submission once `status` is `submitted`. */
  submission: FormSubmission | null
  values: FormSessionValues
  /** Visible blocks of the current step, `message` blocks included. */
  visibleFields: FormBlock[]
}

type StepPosition = { index: number; key: string }

type ServerFailure = { fieldErrors: Map<string, string>; formError: null | string }

const noBlocks: readonly FormBlock[] = []

const emptyErrors: ReadonlyMap<string, string> = new Map()

const networkErrorMessage = 'Could not reach the server. Check your connection and try again.'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSubmission = (value: unknown): value is FormSubmission =>
  isRecord(value) && Array.isArray(value.submissionData)

const toRecord = <Value>(entries: ReadonlyMap<string, Value>): Readonly<Record<string, Value>> => {
  const record: Record<string, Value> = Object.create(null)
  for (const [name, value] of entries) {
    record[name] = value
  }
  return record
}

// Steps saved without a row id are told apart by their position among the visible steps.
const stepKey = (step: FormStep): string =>
  step.id === null || step.id === '' ? `#${step.index}` : step.id

const emptyValue = (block: FormBlock): AnswerValue => {
  if (block.blockType === 'checkbox') {
    return false
  }
  return block.blockType === 'multiSelect' ? [] : ''
}

const readAnswer = (block: FormBlock, raw: unknown): AnswerValue | undefined => {
  if (block.blockType === 'checkbox') {
    return parseBoolean(raw)
  }
  if (block.blockType === 'multiSelect') {
    return parseChoiceList(raw)
  }
  if (typeof raw === 'string') {
    return raw
  }
  return typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : undefined
}

const buildInitialValues = (
  blocks: readonly FormBlock[],
  initialValues: Readonly<Record<string, unknown>> | undefined,
): Map<string, AnswerValue> => {
  const values = new Map<string, AnswerValue>()
  for (const block of blocks) {
    if (!isInputBlock(block) || values.has(block.name)) {
      continue
    }
    const fromInitial =
      initialValues && Object.hasOwn(initialValues, block.name)
        ? readAnswer(block, initialValues[block.name])
        : undefined
    values.set(
      block.name,
      fromInitial ?? readAnswer(block, block.defaultValue) ?? emptyValue(block),
    )
  }
  return values
}

const collectSubmissionData = (
  visibleBlocks: readonly FormBlock[],
  values: ReadonlyMap<string, AnswerValue>,
): SubmissionValue[] => {
  const submissionData: SubmissionValue[] = []
  const seen = new Set<string>()
  for (const block of visibleBlocks) {
    if (!isInputBlock(block) || seen.has(block.name)) {
      continue
    }
    seen.add(block.name)
    submissionData.push({ field: block.name, value: values.get(block.name) ?? emptyValue(block) })
  }
  return submissionData
}

/** Runs the server's validation. With `scope`, keeps only errors on those field names. */
const findErrors = (
  blocks: readonly FormBlock[],
  values: ReadonlyMap<string, AnswerValue>,
  scope?: ReadonlySet<string>,
): Map<string, string> => {
  const visible = resolveVisibility(blocks, values).blocks
  const { errors } = validateAnswers({
    blocks,
    submissionData: collectSubmissionData(visible, values),
  })
  const found = new Map<string, string>()
  for (const { field, message } of errors) {
    if ((!scope || scope.has(field)) && !found.has(field)) {
      found.set(field, message)
    }
  }
  return found
}

const stepFieldNames = (step: FormStep): Set<string> => {
  const names = new Set<string>()
  for (const block of step.blocks) {
    if (isInputBlock(block)) {
      names.add(block.name)
    }
  }
  return names
}

const firstStepWithError = (steps: readonly FormStep[], errors: ReadonlyMap<string, string>) =>
  steps.find((step) => step.blocks.some((block) => isInputBlock(block) && errors.has(block.name)))

const locateStep = (steps: readonly FormStep[], position: StepPosition): number => {
  if (steps.length === 0) {
    return 0
  }
  const byKey = steps.findIndex((step) => stepKey(step) === position.key)
  return byKey === -1 ? Math.min(position.index, steps.length - 1) : byKey
}

const readServerFailure = (
  body: unknown,
  status: number,
  knownNames: ReadonlySet<string>,
): ServerFailure => {
  const fieldErrors = new Map<string, string>()
  const unplaced: string[] = []
  const first = isRecord(body) && Array.isArray(body.errors) ? (body.errors as unknown[])[0] : null
  const entries =
    isRecord(first) && isRecord(first.data) && Array.isArray(first.data.errors)
      ? (first.data.errors as unknown[])
      : []

  for (const entry of entries) {
    if (!isRecord(entry) || typeof entry.message !== 'string') {
      continue
    }
    if (typeof entry.path === 'string' && knownNames.has(entry.path)) {
      if (!fieldErrors.has(entry.path)) {
        fieldErrors.set(entry.path, entry.message)
      }
    } else {
      unplaced.push(entry.message)
    }
  }

  if (unplaced.length > 0) {
    return { fieldErrors, formError: unplaced.join(' ') }
  }
  if (fieldErrors.size > 0) {
    return { fieldErrors, formError: null }
  }
  const message = isRecord(first) && typeof first.message === 'string' ? first.message : undefined
  return { fieldErrors, formError: message ?? `The form could not be sent (status ${status}).` }
}

const readJson = async (response: Response): Promise<unknown> => {
  try {
    return (await response.json()) as unknown
  } catch {
    return undefined
  }
}

/**
 * State for a multi-step form, with no markup. Conditions and validation are the same code the
 * server runs, so what passes here passes there. Safe to render on the server.
 *
 * Mount it with a `key` when the form changes: the hook reads `form` and `initialValues` once.
 */
export const useFormSession = (args: UseFormSessionArgs): FormSession => {
  const { apiRoute = '/api', form, initialValues, submissionsSlug = 'form-submissions' } = args
  const blocks = (form.fields as FormBlock[] | null | undefined) ?? noBlocks

  const [values, setValues] = useState(() => buildInitialValues(blocks, initialValues))
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(emptyErrors)
  const [formError, setFormError] = useState<null | string>(null)
  const [status, setStatus] = useState<FormSessionStatus>('idle')
  const [submission, setSubmission] = useState<FormSubmission | null>(null)
  const [position, setPosition] = useState<StepPosition>({ index: 0, key: '' })

  const valuesRef = useRef(values)
  const isSubmittingRef = useRef(false)
  const submissionRef = useRef<FormSubmission | null>(null)

  const knownNames = useMemo(() => {
    const names = new Set<string>()
    for (const block of blocks) {
      if (isInputBlock(block)) {
        names.add(block.name)
      }
    }
    return names
  }, [blocks])

  const visibility = useMemo(() => resolveVisibility(blocks, values), [blocks, values])
  const { steps } = visibility
  const stepIndex = locateStep(steps, position)
  const step = steps[stepIndex]

  const goToStep = useCallback((target: FormStep): void => {
    setPosition({ index: target.index, key: stepKey(target) })
  }, [])

  const setValue = useCallback(
    (name: string, value: AnswerValue): void => {
      if (!knownNames.has(name)) {
        return
      }
      const nextValues = new Map(valuesRef.current)
      nextValues.set(name, value)
      valuesRef.current = nextValues
      setValues(nextValues)
      setErrors((current) => {
        if (!current.has(name)) {
          return current
        }
        const remaining = new Map(current)
        remaining.delete(name)
        return remaining
      })
    },
    [knownNames],
  )

  const next = useCallback((): boolean => {
    const { steps: currentSteps } = resolveVisibility(blocks, valuesRef.current)
    const index = locateStep(currentSteps, position)
    const current = currentSteps[index]
    const target = currentSteps[index + 1]
    if (!current || !target) {
      return false
    }
    const scope = stepFieldNames(current)
    const found = findErrors(blocks, valuesRef.current, scope)
    setErrors((existing) => {
      const merged = new Map([...existing].filter(([name]) => !scope.has(name)))
      for (const [name, message] of found) {
        merged.set(name, message)
      }
      return merged
    })
    if (found.size > 0) {
      return false
    }
    goToStep(target)
    return true
  }, [blocks, goToStep, position])

  const back = useCallback((): boolean => {
    const { steps: currentSteps } = resolveVisibility(blocks, valuesRef.current)
    const target = currentSteps[locateStep(currentSteps, position) - 1]
    if (!target) {
      return false
    }
    goToStep(target)
    return true
  }, [blocks, goToStep, position])

  const submit = useCallback(async (): Promise<FormSubmission | null> => {
    if (isSubmittingRef.current) {
      return null
    }
    if (submissionRef.current) {
      return submissionRef.current
    }
    const currentValues = valuesRef.current
    const { steps: currentSteps } = resolveVisibility(blocks, currentValues)

    const found = findErrors(blocks, currentValues)
    if (found.size > 0) {
      setErrors(found)
      setFormError(null)
      const target = firstStepWithError(currentSteps, found)
      if (target) {
        goToStep(target)
      }
      return null
    }

    isSubmittingRef.current = true
    setStatus('submitting')
    setFormError(null)
    setErrors(emptyErrors)

    const fail = (failure: ServerFailure): null => {
      setErrors(failure.fieldErrors)
      setFormError(failure.formError)
      setStatus('failed')
      const target = firstStepWithError(currentSteps, failure.fieldErrors)
      if (target) {
        goToStep(target)
      }
      return null
    }

    try {
      const visible = resolveVisibility(blocks, currentValues).blocks
      const route = apiRoute.endsWith('/') ? apiRoute.slice(0, -1) : apiRoute
      let response: Response
      try {
        response = await fetch(`${route}/${submissionsSlug}`, {
          body: JSON.stringify({
            form: form.id,
            submissionData: collectSubmissionData(visible, currentValues),
          }),
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
      } catch {
        return fail({ fieldErrors: new Map(), formError: networkErrorMessage })
      }

      const body = await readJson(response)
      if (!response.ok) {
        return fail(readServerFailure(body, response.status, knownNames))
      }
      const saved = isRecord(body) ? body.doc : undefined
      if (!isSubmission(saved)) {
        return fail({
          fieldErrors: new Map(),
          formError: 'The server answered without the saved submission.',
        })
      }
      submissionRef.current = saved
      setSubmission(saved)
      setStatus('submitted')
      return saved
    } finally {
      isSubmittingRef.current = false
    }
  }, [apiRoute, blocks, form.id, goToStep, knownNames, submissionsSlug])

  const idPrefix = useId()
  const getFieldProps = useCallback(
    (block: FormBlock): FieldProps | null => {
      const name = block.name ?? ''
      return buildFieldProps({
        block,
        error: name === '' ? undefined : errors.get(name),
        idPrefix,
        position: blocks.indexOf(block),
        setValue,
        value: name === '' ? undefined : values.get(name),
      })
    },
    [blocks, errors, idPrefix, setValue, values],
  )

  const valuesRecord = useMemo(() => toRecord(values), [values])
  const errorsRecord = useMemo(() => toRecord(errors), [errors])

  return {
    back,
    errors: errorsRecord,
    formError,
    getFieldProps,
    isFirstStep: stepIndex === 0,
    isLastStep: stepIndex >= steps.length - 1,
    next,
    setValue,
    status,
    step,
    stepIndex,
    steps,
    submission,
    submit,
    values: valuesRecord,
    visibleFields: step ? step.blocks : [],
  }
}
