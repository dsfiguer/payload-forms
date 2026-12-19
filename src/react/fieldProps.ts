import { getScaleBounds, isInputBlock } from '../engine/answerValues.js'
import type { AnswerValue, FormBlock } from '../types.js'

/** The seven shapes a frontend has to design. `blockType` is still on `block` for more detail. */
export type FieldKind =
  | 'checkbox'
  | 'choice'
  | 'choices'
  | 'custom'
  | 'message'
  | 'text'
  | 'textarea'

type FieldChangeEvent = { target: { checked?: boolean; value?: string } }

type FieldAria = {
  'aria-describedby'?: string | undefined
  'aria-invalid'?: true | undefined
}

/** Native attributes and handlers for one control. `type` is absent for a textarea or a select. */
export type FieldInputProps = FieldAria & {
  checked?: boolean
  id: string
  name: string
  onChange: (event: FieldChangeEvent) => void
  required: true | undefined
  type?: 'checkbox' | 'date' | 'email' | 'number' | 'radio' | 'text'
  value?: string
}

/**
 * Put on the wrapper of a group of options, such as a `<fieldset>`. The options themselves carry
 * no `aria-invalid` or `aria-describedby`; the group does.
 */
export type FieldGroupProps = FieldAria & {
  'aria-labelledby': string
  'aria-required'?: true
  role: 'group' | 'radiogroup'
}

/** One option of a `choice` or `choices` field. `inputProps` fits a radio or a checkbox. */
export type FieldOption = {
  inputProps: FieldInputProps
  label: string
  selected: boolean
  value: string
}

/**
 * What it takes to render one visible block with your own markup. A `message` block gets only
 * `kind`, `block` and `label`; the other properties are empty and its rich text is yours to render.
 */
export type FieldProps = {
  block: FormBlock
  /** Props for the error text. Only meaningful when `error` is set. */
  errorProps: { id: string }
  /** Props for the description text. Only meaningful when `description` is set. */
  descriptionProps: { id: string }
  /** Set on `choice` and `choices`. */
  groupProps: FieldGroupProps
  inputProps: FieldInputProps
  /** Props for the label, or for the legend of a group (which takes `id` only). */
  labelProps: { htmlFor: string; id: string }
  description: string | undefined
  error: string | undefined
  kind: FieldKind
  /** The block's label, else its name. */
  label: string
  name: string
  /** Options of `choice` and `choices`. For `scale` the whole numbers from `min` to `max`. */
  options: FieldOption[]
  required: boolean
  value: AnswerValue
}

/**
 * One renderer per `blockType` in `TBlock`, `step` excluded. Use it with the project's generated
 * `Form` type, so a block enabled in `fields` without a renderer fails the build:
 * `satisfies FieldRenderers<NonNullable<Form['fields']>[number], ReactNode>`.
 */
export type FieldRenderers<TBlock extends { blockType: string }, TResult> = {
  [K in Exclude<TBlock['blockType'], 'step'>]: (
    field: FieldProps,
    block: Extract<TBlock, { blockType: K }>,
  ) => TResult
}

export type BuildFieldPropsArgs = {
  block: FormBlock
  error: string | undefined
  idPrefix: string
  /** Position of the block in the form's blocks. Keeps the ids of `message` blocks without an id apart. */
  position?: number
  setValue: (name: string, value: AnswerValue) => void
  value: AnswerValue | undefined
}

const maxScaleOptions = 21

const textTypes: Readonly<Record<string, 'date' | 'email' | 'number'>> = {
  date: 'date',
  email: 'email',
  number: 'number',
}

const kindOf = (blockType: string): FieldKind => {
  switch (blockType) {
    case 'checkbox':
      return 'checkbox'
    case 'country':
    case 'date':
    case 'email':
    case 'number':
    case 'state':
    case 'text':
      return 'text'
    case 'message':
      return 'message'
    case 'multiSelect':
      return 'choices'
    case 'radio':
    case 'scale':
    case 'select':
      return 'choice'
    case 'textarea':
      return 'textarea'
    default:
      return 'custom'
  }
}

const joinIds = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter((id) => id !== undefined).join(' ') || undefined

const scaleOptionValues = (block: FormBlock): string[] => {
  const { max, min } = getScaleBounds(block)
  const values: string[] = []
  for (let number = min; number <= max && values.length < maxScaleOptions; number += 1) {
    values.push(String(number))
  }
  return values
}

const toggleChoice = (chosen: readonly string[], choice: string, isOn: boolean): string[] => {
  const others = chosen.filter((entry) => entry !== choice)
  return isOn ? [...others, choice] : others
}

const emptyValueOf = (kind: FieldKind): AnswerValue => {
  if (kind === 'checkbox') {
    return false
  }
  return kind === 'choices' ? [] : ''
}

const ignoreChange = (): void => undefined

const emptyProps = (
  block: FormBlock,
  kind: FieldKind,
  label: string,
  idPrefix: string,
  position: number | undefined,
): FieldProps => {
  const baseId = `${idPrefix}-${block.id ?? `message-${position ?? 0}`}`
  return {
    block,
    description: undefined,
    descriptionProps: { id: `${baseId}-hint` },
    error: undefined,
    errorProps: { id: `${baseId}-error` },
    groupProps: {
      'aria-describedby': undefined,
      'aria-invalid': undefined,
      'aria-labelledby': `${baseId}-label`,
      role: 'group',
    },
    inputProps: {
      'aria-describedby': undefined,
      'aria-invalid': undefined,
      id: baseId,
      name: '',
      onChange: ignoreChange,
      required: undefined,
    },
    kind,
    label,
    labelProps: { htmlFor: baseId, id: `${baseId}-label` },
    name: '',
    options: [],
    required: false,
    value: '',
  }
}

/** Maps one block, its answer and error to the props a renderer needs. Null for a block with no name. */
export const buildFieldProps = (args: BuildFieldPropsArgs): FieldProps | null => {
  const { block, error, idPrefix, setValue } = args
  const kind = kindOf(block.blockType)
  const label = block.label || block.name || ''

  if (kind === 'message') {
    return emptyProps(block, kind, label, idPrefix, args.position)
  }
  if (!isInputBlock(block)) {
    return null
  }

  const { name } = block
  const value = args.value ?? emptyValueOf(kind)
  const baseId = `${idPrefix}-${block.id ?? name}`
  const labelId = `${baseId}-label`
  const errorId = `${baseId}-error`
  const descriptionId = `${baseId}-hint`
  const description = block.description || undefined
  const aria: FieldAria = {
    'aria-describedby': joinIds(
      description ? descriptionId : undefined,
      error ? errorId : undefined,
    ),
    'aria-invalid': error ? true : undefined,
  }
  const required = block.required === true
  const stringValue = typeof value === 'string' ? value : ''
  const chosen = Array.isArray(value) ? value : []

  const inputProps: FieldInputProps = {
    ...aria,
    id: baseId,
    name,
    onChange: (event) => setValue(name, event.target.value ?? ''),
    required: required ? true : undefined,
  }
  if (kind === 'checkbox') {
    inputProps.checked = value === true
    inputProps.type = 'checkbox'
    inputProps.onChange = (event) => setValue(name, event.target.checked === true)
  } else if (kind === 'text' || kind === 'custom') {
    inputProps.type = textTypes[block.blockType] ?? 'text'
    inputProps.value = stringValue
  } else if (kind === 'textarea' || kind === 'choice') {
    inputProps.value = stringValue
  }

  const options: FieldOption[] = []
  if (kind === 'choice') {
    const entries =
      block.blockType === 'scale'
        ? scaleOptionValues(block).map((entry) => ({ label: entry, value: entry }))
        : (block.options ?? []).map((option) => ({
            label: option.label || option.value,
            value: option.value,
          }))
    for (const [index, entry] of entries.entries()) {
      options.push({
        inputProps: {
          checked: stringValue === entry.value,
          id: `${baseId}-${index}`,
          name,
          onChange: (event) => setValue(name, event.target.value ?? entry.value),
          required: undefined,
          type: 'radio',
          value: entry.value,
        },
        label: entry.label,
        selected: stringValue === entry.value,
        value: entry.value,
      })
    }
  } else if (kind === 'choices') {
    for (const [index, option] of (block.options ?? []).entries()) {
      options.push({
        inputProps: {
          checked: chosen.includes(option.value),
          id: `${baseId}-${index}`,
          name,
          onChange: (event) =>
            setValue(name, toggleChoice(chosen, option.value, event.target.checked === true)),
          required: undefined,
          type: 'checkbox',
          value: option.value,
        },
        label: option.label || option.value,
        selected: chosen.includes(option.value),
        value: option.value,
      })
    }
  }

  return {
    block,
    description,
    descriptionProps: { id: descriptionId },
    error,
    errorProps: { id: errorId },
    groupProps: {
      ...aria,
      'aria-labelledby': labelId,
      ...(kind === 'choice' && required ? { 'aria-required': true as const } : {}),
      role: kind === 'choices' ? 'group' : 'radiogroup',
    },
    inputProps,
    kind,
    label,
    labelProps: { htmlFor: baseId, id: labelId },
    name,
    options,
    required,
    value,
  }
}
