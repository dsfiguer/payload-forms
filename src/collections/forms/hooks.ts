import type {
  Block,
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  Field,
  SanitizedCollectionConfig,
} from 'payload'
import { APIError } from 'payload'

import {
  fieldNameFallback,
  optionValueFallback,
  toGeneratedName,
  uniqueName,
} from '../../engine/generatedNames.js'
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

/**
 * The fields stored at one data level: rows, collapsibles and unnamed tabs hold fields but add
 * no level of their own.
 */
const fieldsAtLevel = (fields: readonly Field[]): Field[] =>
  fields.flatMap((field): Field[] => {
    if (field.type === 'row' || field.type === 'collapsible') {
      return fieldsAtLevel(field.fields)
    }
    if (field.type === 'tabs') {
      return field.tabs.flatMap((tab) =>
        'name' in tab && tab.name ? [] : fieldsAtLevel(tab.fields),
      )
    }
    return [field]
  })

const hasFieldNamed = (block: Block, fieldName: string): boolean =>
  fieldsAtLevel(block.fields).some((field) => 'name' in field && field.name === fieldName)

const blocksOfCollection = (collection: SanitizedCollectionConfig): Block[] => {
  const field = fieldsAtLevel(collection.fields).find(
    (candidate) => candidate.type === 'blocks' && candidate.name === 'fields',
  )
  return field?.type === 'blocks' ? field.blocks : []
}

const readFilled = (value: unknown): string =>
  typeof value === 'string' && value.trim() !== '' ? value : ''

type LocaleSettings = { defaultLocale?: string } | false | undefined

/**
 * A label is a string, or a map of locale to string when written with locale `all`. The map is
 * read in the default locale, else its first filled string.
 */
const readLabel = (value: unknown, localization: LocaleSettings): string => {
  if (!isRecord(value)) {
    return readFilled(value)
  }
  const defaultLocale = localization ? localization.defaultLocale : undefined
  const preferred = defaultLocale === undefined ? '' : readFilled(value[defaultLocale])
  return preferred !== '' ? preferred : (Object.values(value).map(readFilled).find(Boolean) ?? '')
}

const findStoredRow = (
  stored: unknown,
  row: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  if (!Array.isArray(stored) || typeof row.id !== 'string') {
    return undefined
  }
  return (stored as unknown[]).find(
    (candidate): candidate is Record<string, unknown> =>
      isRecord(candidate) && candidate.id === row.id,
  )
}

const restoreOptionValues = (options: unknown[], storedOptions: unknown): unknown[] =>
  options.map((option) => {
    if (!isRecord(option) || readFilled(option.value) !== '') {
      return option
    }
    const stored = findStoredRow(storedOptions, option)
    const value = stored ? readFilled(stored.value) : ''
    return value === '' ? option : { ...option, value }
  })

const storedValues = (storedOptions: unknown): string[] =>
  Array.isArray(storedOptions)
    ? (storedOptions as unknown[]).map((option) =>
        isRecord(option) ? readFilled(option.value) : '',
      )
    : []

const fillOptionValues = (
  options: unknown[],
  storedOptions: unknown,
  localization: LocaleSettings,
): unknown[] => {
  const taken = new Set([
    ...options.map((option) => (isRecord(option) ? readFilled(option.value) : '')),
    ...storedValues(storedOptions),
  ])
  return options.map((option) => {
    if (!isRecord(option) || readFilled(option.value) !== '') {
      return option
    }
    const label = readLabel(option.label, localization)
    if (label === '') {
      return option
    }
    const value = uniqueName(toGeneratedName(label, optionValueFallback), taken)
    taken.add(value)
    return { ...option, value }
  })
}

/**
 * Fills an empty block `name` and empty option `value` from the label, by the rule the admin
 * uses, so creates through the API need neither. A value that is set is never changed. On update
 * a row sent without its name or value gets the stored one back, found by row id, and only rows
 * that were never stored get a generated one.
 */
export const fillGeneratedNames: CollectionBeforeValidateHook = ({
  collection,
  data,
  operation,
  originalDoc,
  req,
}) => {
  const rows: unknown = data?.fields
  if (!data || !Array.isArray(rows)) {
    return data
  }
  const localization = req.payload.config.localization as LocaleSettings
  const blockConfigs = blocksOfCollection(collection)
  const storedRows: unknown = operation === 'update' ? originalDoc?.fields : undefined
  const configOf = (row: unknown) =>
    isRecord(row) ? blockConfigs.find((candidate) => candidate.slug === row.blockType) : undefined

  const restored = (rows as unknown[]).map((row) => {
    const config = configOf(row)
    if (!isRecord(row) || !config) {
      return row
    }
    const stored = findStoredRow(storedRows, row)
    if (!stored || stored.blockType !== row.blockType) {
      return row
    }
    let block = row
    const storedName = readFilled(stored.name)
    if (hasFieldNamed(config, 'name') && readFilled(row.name) === '' && storedName !== '') {
      block = { ...block, name: storedName }
    }
    if (hasFieldNamed(config, 'options') && Array.isArray(block.options)) {
      block = { ...block, options: restoreOptionValues(block.options as unknown[], stored.options) }
    }
    return block
  })

  const takenNames = new Set([
    ...restored.map((row) => (isRecord(row) ? readFilled(row.name) : '')),
    ...(Array.isArray(storedRows)
      ? (storedRows as unknown[]).map((row) => (isRecord(row) ? readFilled(row.name) : ''))
      : []),
  ])
  const filled = restored.map((row) => {
    const config = configOf(row)
    if (!isRecord(row) || !config) {
      return row
    }
    let block = row
    const label = readLabel(row.label, localization)
    if (hasFieldNamed(config, 'name') && readFilled(row.name) === '' && label !== '') {
      const name = uniqueName(toGeneratedName(label, fieldNameFallback), takenNames)
      takenNames.add(name)
      block = { ...block, name }
    }
    if (hasFieldNamed(config, 'options') && Array.isArray(block.options)) {
      const stored = findStoredRow(storedRows, row)
      block = {
        ...block,
        options: fillOptionValues(block.options as unknown[], stored?.options, localization),
      }
    }
    return block
  })
  return { ...data, fields: filled }
}
