import type {
  Block,
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Field,
  SelectField,
} from 'payload'

import type { FormattedEmail, FormType } from './types.js'
import { allFormTypes } from './types.js'

export type FieldsOverride = (args: { defaultFields: Field[] }) => Field[]

export type FormsCollectionOverrides = { fields?: FieldsOverride } & Partial<
  Omit<CollectionConfig, 'fields'>
>

/**
 * Overrides for the `payment` block. `paymentProcessor` becomes a select field in the block.
 */
export type PaymentFieldConfig = Partial<Block> & {
  paymentProcessor?: Partial<Omit<SelectField, 'hasMany' | 'type' | 'validate'>>
}

export type FieldsOption = Record<string, boolean | PaymentFieldConfig>

export type BeforeEmail = (
  emails: FormattedEmail[],
  afterChangeParams: Parameters<CollectionAfterChangeHook>[0],
) => FormattedEmail[] | Promise<FormattedEmail[]>

type BeforeChangeParams = Parameters<CollectionBeforeChangeHook>[0]

export type HandlePayment = (
  beforeChangeParams: BeforeChangeParams,
) => BeforeChangeParams['data'] | Promise<BeforeChangeParams['data'] | void> | void

export type FormsPluginOptions = {
  /**
   * Called with the emails about to be sent. Return the emails to send. Default: none.
   */
  beforeEmail?: BeforeEmail
  /**
   * Recipient for an email that has none. Default: the email adapter's default from address.
   */
  defaultToEmail?: string
  /**
   * Turns the plugin's behaviour off: new submissions are refused and nothing is scored, paid for
   * or emailed. Collections, fields, admin components and the Results tab stay registered.
   * Default: `false`.
   */
  disabled?: boolean
  /**
   * Turns field blocks on or off (`true` or `false`), overrides a built-in block (an object), or
   * adds a custom block (an object with `slug` and `fields`). Default: every built-in block on
   * except `payment`. File uploads are not supported.
   */
  fields?: FieldsOption
  /**
   * Which form types an editor can pick. With one entry the selector is hidden.
   * Default: `['form', 'survey', 'quiz', 'assessment']`.
   */
  formTypes?: FormType[]
  /**
   * Changes the forms collection. `fields` is a function that receives the default fields.
   * Default: `{}` (slug `forms`).
   */
  formOverrides?: FormsCollectionOverrides
  /**
   * Changes the submissions collection. `fields` is a function that receives the default fields.
   * Default: `{}` (slug `form-submissions`).
   */
  formSubmissionOverrides?: FormsCollectionOverrides
  /**
   * Called before a submission is saved. Return the data to save, or nothing. Default: none.
   */
  handlePayment?: HandlePayment
  /**
   * Collection slugs a form redirect can point to. Default: none.
   */
  redirectRelationships?: string[]
}

export type ResolvedFormsPluginOptions = {
  beforeEmail: BeforeEmail | undefined
  defaultToEmail: string | undefined
  disabled: boolean
  /** Every built-in block is listed, with the defaults filled in. */
  fields: FieldsOption
  formOverrides: FormsCollectionOverrides
  formSlug: string
  formSubmissionOverrides: FormsCollectionOverrides
  formSubmissionSlug: string
  formTypes: FormType[]
  handlePayment: HandlePayment | undefined
  redirectRelationships: string[]
}

export const optionError = (option: string, problem: string, fix: string): Error =>
  new Error(`[@dsfiguer/payload-forms] ${option}: ${problem}. ${fix}`)

export const defaultFormSlug = 'forms'
export const defaultFormSubmissionSlug = 'form-submissions'

const optionNames = [
  'beforeEmail',
  'defaultToEmail',
  'disabled',
  'fields',
  'formOverrides',
  'formSubmissionOverrides',
  'formTypes',
  'handlePayment',
  'redirectRelationships',
]

const builtInFieldNames = [
  'checkbox',
  'country',
  'date',
  'email',
  'message',
  'multiSelect',
  'number',
  'payment',
  'radio',
  'scale',
  'select',
  'state',
  'step',
  'text',
  'textarea',
]

const fieldsOffByDefault = ['payment']

const formTypesHint = 'Use "form", "survey", "quiz" or "assessment".'

const editDistance = (from: string, to: string): number => {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let row = 1; row <= from.length; row++) {
    const current = [row]
    for (let column = 1; column <= to.length; column++) {
      const substitution = (previous[column - 1] ?? 0) + (from[row - 1] === to[column - 1] ? 0 : 1)
      current.push(
        Math.min((previous[column] ?? 0) + 1, (current[column - 1] ?? 0) + 1, substitution),
      )
    }
    previous = current
  }
  return previous[to.length] ?? 0
}

const closestOptionName = (name: string): string | undefined => {
  let best: string | undefined
  let bestDistance = 3
  for (const optionName of optionNames) {
    const distance = editDistance(name.toLowerCase(), optionName.toLowerCase())
    if (distance < bestDistance) {
      best = optionName
      bestDistance = distance
    }
  }
  return best
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const kindOf = (value: unknown): string => {
  if (value === null) {
    return 'null'
  }
  if (Array.isArray(value)) {
    return 'array'
  }
  return typeof value
}

const describeValue = (value: unknown): string =>
  typeof value === 'object' && value !== null ? kindOf(value) : String(value)

const rejectUnknownOptions = (input: Record<string, unknown>): void => {
  if (Object.hasOwn(input, 'uploadCollections')) {
    throw optionError('uploadCollections', 'file uploads are not supported', 'Remove it.')
  }
  for (const name of Object.keys(input)) {
    if (!optionNames.includes(name)) {
      const closest = closestOptionName(name)
      throw optionError(
        name,
        'unknown option',
        closest ? `Did you mean "${closest}"?` : 'Remove it.',
      )
    }
  }
}

const resolveFormTypes = (value: unknown): FormType[] => {
  if (value === undefined) {
    return [...allFormTypes]
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw optionError('formTypes', 'must be a non-empty array', formTypesHint)
  }
  const formTypes: FormType[] = []
  for (const entry of value as unknown[]) {
    const formType = allFormTypes.find((candidate) => candidate === entry)
    if (formType === undefined) {
      throw optionError('formTypes', `unknown type "${describeValue(entry)}"`, formTypesHint)
    }
    if (formTypes.includes(formType)) {
      throw optionError('formTypes', `"${formType}" is listed twice`, 'Remove one.')
    }
    formTypes.push(formType)
  }
  return formTypes
}

const isCustomBlock = (value: unknown): value is Partial<Block> =>
  isPlainObject(value) &&
  typeof value.slug === 'string' &&
  value.slug !== '' &&
  Array.isArray(value.fields)

const resolveFields = (value: unknown): FieldsOption => {
  if (value !== undefined && !isPlainObject(value)) {
    throw optionError('fields', 'must be an object', 'Pass { <field>: true | false | overrides }.')
  }
  const entries = new Map<string, boolean | PaymentFieldConfig>(
    builtInFieldNames.map((name) => [name, !fieldsOffByDefault.includes(name)]),
  )

  for (const [key, setting] of Object.entries(value ?? {})) {
    if (key === 'upload') {
      if (setting !== undefined && setting !== false) {
        throw optionError('fields.upload', 'file uploads are not supported', 'Remove it.')
      }
      continue
    }
    if (setting === undefined) {
      continue
    }
    if (builtInFieldNames.includes(key)) {
      if (typeof setting !== 'boolean' && !isPlainObject(setting)) {
        throw optionError(
          `fields.${key}`,
          'must be true, false or an object',
          `Got ${kindOf(setting)}.`,
        )
      }
      entries.set(key, setting)
      continue
    }
    if (!isCustomBlock(setting)) {
      throw optionError(
        `fields.${key}`,
        'unknown field',
        'Use a built-in field name, or pass a block with slug and fields.',
      )
    }
    entries.set(key, setting)
  }

  return Object.fromEntries(entries)
}

const resolveCollectionOverrides = (
  name: 'formOverrides' | 'formSubmissionOverrides',
  value: unknown,
): FormsCollectionOverrides => {
  if (value === undefined) {
    return {}
  }
  if (!isPlainObject(value)) {
    throw optionError(name, 'must be an object', 'Pass collection options.')
  }
  if (value.fields !== undefined && typeof value.fields !== 'function') {
    throw optionError(
      `${name}.fields`,
      'must be a function',
      'Pass ({ defaultFields }) => [...defaultFields].',
    )
  }
  if (value.slug !== undefined && (typeof value.slug !== 'string' || value.slug === '')) {
    throw optionError(
      `${name}.slug`,
      'must be a non-empty string',
      `Got ${typeof value.slug === 'string' ? 'an empty string' : kindOf(value.slug)}.`,
    )
  }
  return { ...(value as FormsCollectionOverrides) }
}

const assertFunctionOrUndefined = (name: 'beforeEmail' | 'handlePayment', value: unknown): void => {
  if (value !== undefined && typeof value !== 'function') {
    throw optionError(name, 'must be a function', `Got ${kindOf(value)}.`)
  }
}

const resolveRedirectRelationships = (value: unknown): string[] => {
  if (value === undefined) {
    return []
  }
  if (!Array.isArray(value)) {
    throw optionError(
      'redirectRelationships',
      'must be an array of collection slugs',
      `Got ${kindOf(value)}.`,
    )
  }
  const entries: unknown[] = value
  for (const entry of entries) {
    if (typeof entry !== 'string' || entry === '') {
      throw optionError(
        'redirectRelationships',
        'must be an array of collection slugs',
        `Got an array with ${entry === '' ? 'an empty string' : kindOf(entry)}.`,
      )
    }
  }
  return entries.filter((entry) => typeof entry === 'string')
}

export const resolveOptions = (
  input: FormsPluginOptions | undefined,
): ResolvedFormsPluginOptions => {
  if (input !== undefined && !isPlainObject(input)) {
    throw optionError('options', 'must be an object', 'Pass formsPlugin({ ... }) or formsPlugin().')
  }
  const raw: Record<string, unknown> = input ?? {}
  rejectUnknownOptions(raw)

  const formTypes = resolveFormTypes(raw.formTypes)
  const fields = resolveFields(raw.fields)
  const formOverrides = resolveCollectionOverrides('formOverrides', raw.formOverrides)
  const formSubmissionOverrides = resolveCollectionOverrides(
    'formSubmissionOverrides',
    raw.formSubmissionOverrides,
  )
  assertFunctionOrUndefined('beforeEmail', raw.beforeEmail)
  assertFunctionOrUndefined('handlePayment', raw.handlePayment)
  const { beforeEmail, handlePayment } = input ?? {}

  const { defaultToEmail } = raw
  if (
    defaultToEmail !== undefined &&
    (typeof defaultToEmail !== 'string' || defaultToEmail.trim() === '')
  ) {
    throw optionError('defaultToEmail', 'must be a non-empty string', 'Pass an email address.')
  }

  const redirectRelationships = resolveRedirectRelationships(raw.redirectRelationships)

  const { disabled = false } = raw
  if (typeof disabled !== 'boolean') {
    throw optionError('disabled', 'must be true or false', `Got ${kindOf(disabled)}.`)
  }

  const formSlug = formOverrides.slug ?? defaultFormSlug
  const formSubmissionSlug = formSubmissionOverrides.slug ?? defaultFormSubmissionSlug
  if (formSubmissionSlug === formSlug) {
    throw optionError(
      'formSubmissionOverrides.slug',
      `is the same as the forms slug "${formSlug}"`,
      'Use another slug.',
    )
  }

  return {
    beforeEmail,
    defaultToEmail,
    disabled,
    fields,
    formOverrides,
    formSlug,
    formSubmissionOverrides,
    formSubmissionSlug,
    formTypes,
    handlePayment,
    redirectRelationships,
  }
}

/**
 * Checks the resolved slugs against the collections already in the config, which only the plugin
 * function knows about.
 */
export const assertSlugsAvailable = (
  options: Pick<ResolvedFormsPluginOptions, 'formSlug' | 'formSubmissionSlug'>,
  existingSlugs: readonly string[],
): void => {
  const checks = [
    { option: 'formOverrides.slug', slug: options.formSlug },
    { option: 'formSubmissionOverrides.slug', slug: options.formSubmissionSlug },
  ]
  for (const { option, slug } of checks) {
    if (existingSlugs.includes(slug)) {
      throw optionError(
        option,
        `a collection with slug "${slug}" already exists`,
        'Use another slug, or remove the other plugin.',
      )
    }
  }
}

export const assertRedirectRelationships = (
  options: Pick<ResolvedFormsPluginOptions, 'redirectRelationships'>,
  knownSlugs: readonly string[],
): void => {
  for (const slug of options.redirectRelationships) {
    if (!knownSlugs.includes(slug)) {
      throw optionError(
        'redirectRelationships',
        `no collection with slug "${slug}"`,
        `Use one of: ${knownSlugs.join(', ')}.`,
      )
    }
  }
}
