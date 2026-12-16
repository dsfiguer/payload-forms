import type { PayloadRequest, TypedLocale } from 'payload'

import type { Email, FormBlock, FormType, Outcome, RespondentResultMode } from '../../types.js'
import { allFormTypes, allRespondentResultModes } from '../../types.js'
import { asCollectionSlug, asLocale } from '../slug.js'
import { isFormBlock, isRecord } from './validators.js'

export type LoadedForm = {
  answerKeys: unknown
  blocks: FormBlock[]
  emails: Email[]
  formType: FormType
  id: number | string
  outcomes: Outcome[]
  passMark: number | null
  respondentResult: RespondentResultMode
}

const isEmail = (value: unknown): value is Email => isRecord(value)

export const readId = (value: unknown): number | string | undefined => {
  if (typeof value === 'string' && value !== '') {
    return value
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  return isRecord(value) && 'id' in value && !isRecord(value.id) ? readId(value.id) : undefined
}

/**
 * The request's own locale is used, except that `all` becomes the default locale: scoring and
 * emails need plain text, not one value per locale.
 */
const localeOverride = (req: PayloadRequest): TypedLocale | undefined => {
  const { localization } = req.payload.config
  return req.locale === 'all' && localization ? asLocale(localization.defaultLocale) : undefined
}

const readOutcomes = (value: unknown): Outcome[] =>
  (Array.isArray(value) ? (value as unknown[]) : []).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.title !== 'string') {
      return []
    }
    const fromScore = typeof entry.fromScore === 'number' ? entry.fromScore : Number.NaN
    return Number.isFinite(fromScore)
      ? [
          {
            description: typeof entry.description === 'string' ? entry.description : null,
            fromScore,
            title: entry.title,
          },
        ]
      : []
  })

/**
 * Reads a form for scoring and emails. It ignores access rules, uses the request locale and does
 * not populate relationships. Returns null when the form does not exist.
 */
export const loadForm = async (args: {
  formSlug: string
  id: unknown
  req: PayloadRequest
}): Promise<LoadedForm | null> => {
  const { formSlug, id, req } = args
  const formId = readId(id)
  if (formId === undefined) {
    return null
  }

  let document: unknown
  try {
    document = await req.payload.findByID({
      id: formId,
      collection: asCollectionSlug(formSlug),
      depth: 0,
      locale: localeOverride(req),
      overrideAccess: true,
      req,
    })
  } catch {
    return null
  }
  if (!isRecord(document)) {
    return null
  }

  const formType = allFormTypes.find((candidate) => candidate === document.formType) ?? 'form'
  const respondentResult = allRespondentResultModes.find(
    (candidate) => candidate === document.respondentResult,
  )

  return {
    id: formId,
    answerKeys: document.answerKeys,
    blocks: (Array.isArray(document.fields) ? (document.fields as unknown[]) : []).filter(
      isFormBlock,
    ),
    emails: (Array.isArray(document.emails) ? (document.emails as unknown[]) : []).filter(isEmail),
    formType,
    outcomes: readOutcomes(document.outcomes),
    passMark: typeof document.passMark === 'number' ? document.passMark : null,
    respondentResult: respondentResult ?? 'score',
  }
}
