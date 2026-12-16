import type { PayloadRequest } from 'payload'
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
  /** Submissions handed over, as far as the user may read them. */
  read: number
  /** Submissions this form has when reading began. */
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

const newestCreatedAt = (doc: unknown): string | undefined => {
  const createdAt = isRecord(doc) ? doc.createdAt : undefined
  return typeof createdAt === 'string' ? createdAt : undefined
}

/**
 * Reads the form's submissions with the user's own access, 500 a page, newest first, up to
 * 10,000, and hands each page to `onRows`. Only the answers and the result are selected. Pages
 * after the first stop at the newest submission of the first page, so submissions that arrive
 * during the read do not shift the pages. `req` carries the user and the request's headers to
 * the access functions.
 */
export const loadSubmissionRows = async ({
  formId,
  onRows,
  req,
  slug,
}: {
  formId: number | string
  onRows: (rows: SubmissionRow[]) => void
  req: PayloadRequest
  slug: string
}): Promise<LoadedSubmissions> => {
  let read = 0
  let total = 0
  let newest: string | undefined
  try {
    for (let page = 1; read < resultsRowLimit; page++) {
      const result = await req.payload.find({
        collection: asCollectionSlug(slug),
        depth: 0,
        limit: Math.min(resultsPageSize, resultsRowLimit - read),
        overrideAccess: false,
        page,
        pagination: true,
        req,
        select: { createdAt: true, result: true, submissionData: true },
        sort: ['-createdAt', '-id'],
        where:
          newest === undefined
            ? { form: { equals: formId } }
            : { and: [{ form: { equals: formId } }, { createdAt: { less_than_equal: newest } }] },
      })
      if (page === 1) {
        total = result.totalDocs
        newest = newestCreatedAt(result.docs[0])
      }
      read += result.docs.length
      onRows(result.docs.map(toRow))
      if (!result.hasNextPage || result.docs.length === 0) {
        break
      }
    }
  } catch (error) {
    if (error instanceof Forbidden) {
      return { isDenied: true, isTruncated: false, read: 0, total: 0 }
    }
    throw error
  }
  return { isDenied: false, isTruncated: total > read, read, total }
}
