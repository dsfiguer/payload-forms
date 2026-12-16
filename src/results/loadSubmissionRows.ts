import type { Payload, TypedUser } from 'payload'
import { Forbidden } from 'payload'

import { asCollectionSlug } from '../collections/slug.js'
import type { SubmissionRow } from './aggregateResults.js'

export const resultsPageSize = 500
export const resultsRowLimit = 10_000

export type LoadedSubmissions = {
  /** The user may not read submissions. */
  isDenied: boolean
  /** There are more submissions than were read. */
  isTruncated: boolean
  /** Newest first. */
  rows: SubmissionRow[]
  /** Submissions this form has, as far as the user may read them. */
  total: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const toRow = (doc: unknown): SubmissionRow => {
  if (!isRecord(doc)) {
    return {}
  }
  const row: SubmissionRow = {}
  if (Array.isArray(doc.submissionData)) {
    row.submissionData = (doc.submissionData as unknown[]).filter(isRecord).map((entry) => ({
      field: typeof entry.field === 'string' ? entry.field : null,
      value: typeof entry.value === 'string' ? entry.value : null,
    }))
  }
  if (isRecord(doc.result)) {
    const { outcome, passed, percentage } = doc.result
    row.result = {
      outcome:
        isRecord(outcome) && typeof outcome.title === 'string' ? { title: outcome.title } : null,
      passed: typeof passed === 'boolean' ? passed : null,
      percentage: typeof percentage === 'number' ? percentage : null,
    }
  }
  return row
}

/**
 * Reads the form's submissions with the user's own access, 500 a page, newest first, up to
 * 10,000. Only the answers and the result are selected.
 */
export const loadSubmissionRows = async ({
  formId,
  payload,
  slug,
  user,
}: {
  formId: number | string
  payload: Payload
  slug: string
  user: TypedUser | undefined
}): Promise<LoadedSubmissions> => {
  const rows: SubmissionRow[] = []
  let total = 0
  try {
    for (let page = 1; rows.length < resultsRowLimit; page++) {
      const result = await payload.find({
        collection: asCollectionSlug(slug),
        depth: 0,
        limit: resultsPageSize,
        overrideAccess: false,
        page,
        pagination: true,
        select: { result: true, submissionData: true },
        sort: '-createdAt',
        user,
        where: { form: { equals: formId } },
      })
      total = result.totalDocs
      rows.push(...result.docs.map(toRow))
      if (!result.hasNextPage) {
        break
      }
    }
  } catch (error) {
    if (error instanceof Forbidden) {
      return { isDenied: true, isTruncated: false, rows: [], total: 0 }
    }
    throw error
  }
  return { isDenied: false, isTruncated: total > rows.length, rows, total }
}
