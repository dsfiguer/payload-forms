import type {
  CollectionAfterOperationHook,
  CollectionBeforeChangeHook,
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  PayloadRequest,
} from 'payload'
import { APIError, ValidationError } from 'payload'

import { scoreAnswers } from '../../engine/scoreAnswers.js'
import { validateAnswers } from '../../engine/validateAnswers.js'
import type { ResolvedFormsPluginOptions } from '../../options.js'
import type { FormResult, RespondentResult, ReviewEntry, StoredAnswer } from '../../types.js'
import { isAdminRequest } from '../access.js'
import { loadForm, readId } from '../forms/loadForm.js'
import { isRecord } from '../forms/validators.js'
import { asCollectionSlug } from '../slug.js'

export const formMissingMessage = 'Cannot create this submission because this form does not exist.'
export const disabledMessage = 'Forms are not accepting submissions.'

const hiddenFormFields = ['answerKeys', 'emails', 'outcomes']

const validationError = (
  options: ResolvedFormsPluginOptions,
  req: PayloadRequest,
  errors: { message: string; path: string }[],
): ValidationError =>
  new ValidationError({ collection: options.formSubmissionSlug, errors, req }, req.t)

const readStoredAnswers = (submissionData: unknown): StoredAnswer[] =>
  (Array.isArray(submissionData) ? (submissionData as unknown[]) : []).flatMap((entry) =>
    isRecord(entry) && typeof entry.field === 'string' && typeof entry.value === 'string'
      ? [{ field: entry.field, value: entry.value }]
      : [],
  )

export const refuseWhenDisabled =
  (options: ResolvedFormsPluginOptions): CollectionBeforeOperationHook =>
  ({ args, operation }) => {
    if (operation === 'create' && options.disabled) {
      throw new APIError(disabledMessage, 503, null, true)
    }
    return args
  }

export const validateSubmission =
  (options: ResolvedFormsPluginOptions): CollectionBeforeValidateHook =>
  async ({ data, operation, req }) => {
    if (operation !== 'create' || options.disabled || !data) {
      return data
    }
    const form = await loadForm({ id: data.form, formSlug: options.formSlug, req })
    if (!form) {
      throw validationError(options, req, [{ message: formMissingMessage, path: 'form' }])
    }
    const { answers, errors } = validateAnswers({
      blocks: form.blocks,
      submissionData: data.submissionData ?? [],
    })
    if (errors.length > 0) {
      throw validationError(
        options,
        req,
        errors.map(({ field, message }) => ({ message, path: field })),
      )
    }
    return {
      ...data,
      submissionData: answers.map(({ field, value }) => ({ field, value })),
    }
  }

const toStoredResult = (result: FormResult): Record<string, unknown> => ({
  maxScore: result.maxScore,
  outcome: result.outcome ?? undefined,
  passed: result.passed,
  percentage: result.percentage,
  score: result.score,
})

/**
 * Scores the submission and calls `handlePayment`. The stored result is always set here, so
 * nothing a request sent for it survives, not even with `overrideAccess`.
 */
export const scoreAndCharge =
  (options: ResolvedFormsPluginOptions): CollectionBeforeChangeHook =>
  async (params) => {
    const { data, operation, req } = params
    if (operation !== 'create' || options.disabled) {
      return data
    }
    const form = await loadForm({ id: data.form, formSlug: options.formSlug, req })
    if (!form) {
      throw validationError(options, req, [{ message: formMissingMessage, path: 'form' }])
    }
    const scored = scoreAnswers({
      answerKeys: form.answerKeys,
      answers: readStoredAnswers(data.submissionData),
      blocks: form.blocks,
      formType: form.formType,
      outcomes: form.outcomes,
      passMark: form.passMark,
    })
    const storedResult = scored ? toStoredResult(scored.result) : undefined

    const withStoredResult = (candidate: Record<string, unknown>): Record<string, unknown> => {
      const { result: _discarded, ...rest } = candidate
      return storedResult ? { ...rest, result: storedResult } : rest
    }

    let nextData = withStoredResult(data)
    if (options.handlePayment) {
      const charged: unknown = await options.handlePayment({ ...params, data: nextData })
      if (isRecord(charged)) {
        nextData = withStoredResult(charged)
      }
    }
    return nextData
  }

const withoutFormSecrets = (form: unknown): unknown => {
  if (!isRecord(form)) {
    return form
  }
  const visible = { ...form }
  for (const name of hiddenFormFields) {
    delete visible[name]
  }
  return visible
}

const readRespondentResult = (stored: unknown): RespondentResult | undefined => {
  if (!isRecord(stored) || typeof stored.score !== 'number') {
    return undefined
  }
  const outcome = isRecord(stored.outcome) ? stored.outcome : {}
  return {
    maxScore: typeof stored.maxScore === 'number' ? stored.maxScore : 0,
    outcome:
      typeof outcome.title === 'string'
        ? {
            description: typeof outcome.description === 'string' ? outcome.description : null,
            title: outcome.title,
          }
        : null,
    passed: typeof stored.passed === 'boolean' ? stored.passed : null,
    percentage: typeof stored.percentage === 'number' ? stored.percentage : 0,
    score: stored.score,
  }
}

/**
 * Puts `result` (and `review` for a quiz that shows answers) on the create response as the form
 * allows. The stored result is read again because field access already removed it from the
 * response of a public request.
 */
// The hook must return the document type Payload gives a create. The shaped copy has the same keys
// plus `result` and `review`, which the stored schema does not type for the respondent.
const asResponseOf = <Original>(_original: Original, shaped: Record<string, unknown>): Original =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  shaped as Original

export const shapeCreateResponse =
  (options: ResolvedFormsPluginOptions): CollectionAfterOperationHook =>
  async (params) => {
    if (params.operation !== 'create' || !isRecord(params.result)) {
      return params.result
    }
    const { args, req, result } = params
    const response: Record<string, unknown> = { ...result }
    delete response.result
    delete response.review

    const mayReadFormSecrets = args.overrideAccess !== false || isAdminRequest(req)
    if (!mayReadFormSecrets) {
      response.form = withoutFormSecrets(response.form)
    }

    const submissionId = readId(response.id)
    const form = await loadForm({ id: response.form, formSlug: options.formSlug, req })
    if (
      options.disabled ||
      !form ||
      submissionId === undefined ||
      (form.formType !== 'quiz' && form.formType !== 'assessment') ||
      form.respondentResult === 'none'
    ) {
      return asResponseOf(result, response)
    }

    const stored: unknown = await req.payload.findByID({
      id: submissionId,
      collection: asCollectionSlug(options.formSubmissionSlug),
      depth: 0,
      overrideAccess: true,
      req,
    })
    const respondentResult = readRespondentResult(isRecord(stored) ? stored.result : undefined)
    if (!respondentResult) {
      return asResponseOf(result, response)
    }
    response.result = respondentResult

    if (form.formType === 'quiz' && form.respondentResult === 'answers') {
      const review: ReviewEntry[] =
        scoreAnswers({
          answerKeys: form.answerKeys,
          answers: readStoredAnswers(isRecord(stored) ? stored.submissionData : undefined),
          blocks: form.blocks,
          formType: form.formType,
          passMark: form.passMark,
        })?.review ?? []
      response.review = review
    }
    return asResponseOf(result, response)
  }
