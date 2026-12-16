import type { CollectionBeforeOperationHook } from 'payload'
import { APIError } from 'payload'

import { isRecord } from './validators.js'

const protectedFieldNames = ['answerKeys', 'emails', 'outcomes']

const sortEntries = (sort: unknown): string[] => {
  if (typeof sort === 'string') {
    return sort.split(',')
  }
  if (Array.isArray(sort)) {
    return (sort as unknown[]).flatMap(sortEntries)
  }
  return []
}

const readSort = (args: unknown): unknown => (isRecord(args) ? args.sort : undefined)

const namesProtectedField = (entry: string): boolean =>
  entry
    .trim()
    .replace(/^[+-]+/, '')
    .split('.')
    .some((part) => protectedFieldNames.includes(part))

/**
 * Before 3.88 Payload does not check field access on sort paths, so sorting by `answerKeys`,
 * `outcomes` or `emails` would leak their order to anyone who can read forms.
 */
export const refuseProtectedSort: CollectionBeforeOperationHook = ({ args }) => {
  if (sortEntries(readSort(args)).some(namesProtectedField)) {
    throw new APIError('You cannot sort by this field.', 403, null, true)
  }
  return args
}
