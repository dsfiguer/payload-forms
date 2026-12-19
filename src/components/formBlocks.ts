import type { FormState } from 'payload'

export const blocksPath = 'fields'

export const answerKeysPath = 'answerKeys'

export type BlockOption = {
  id: string
  /** The value was not empty when the form loaded. */
  isSaved?: boolean
  label: string
  value: string
}

export type BlockSummary = {
  blockType: string
  id: string
  index: number
  /** The name was not empty when the form loaded. */
  isSaved?: boolean
  label: string
  name: string
  options: BlockOption[]
}

const nonInputBlockTypes: ReadonlySet<string> = new Set(['message', 'step'])

export const choiceBlockTypes: ReadonlySet<string> = new Set(['multiSelect', 'radio', 'select'])

export const singleChoiceBlockTypes: ReadonlySet<string> = new Set(['radio', 'select'])

const isSavedAt = (state: FormState, path: string): boolean => {
  const initial = state[path]?.initialValue
  return typeof initial === 'string' && initial !== ''
}

const textAt = (state: FormState, path: string): string => {
  const value = state[path]?.value
  if (typeof value === 'string') {
    return value
  }
  return typeof value === 'number' ? String(value) : ''
}

/**
 * Reads the blocks of the form's `fields` list from form state: type, name, label and options.
 * Row ids identify a block or option while its name or value is being edited.
 */
export const readBlocks = (state: FormState | undefined): BlockSummary[] => {
  const rows = state?.[blocksPath]?.rows
  if (!state || !Array.isArray(rows)) {
    return []
  }
  return rows.map((row, index): BlockSummary => {
    const prefix = `${blocksPath}.${index}`
    const optionRows = state[`${prefix}.options`]?.rows
    const options = Array.isArray(optionRows)
      ? optionRows.map((optionRow, optionIndex): BlockOption => ({
          id: optionRow.id,
          isSaved: isSavedAt(state, `${prefix}.options.${optionIndex}.value`),
          label: textAt(state, `${prefix}.options.${optionIndex}.label`),
          value: textAt(state, `${prefix}.options.${optionIndex}.value`),
        }))
      : []
    return {
      id: row.id,
      blockType: textAt(state, `${prefix}.blockType`) || (row.blockType ?? ''),
      index,
      isSaved: isSavedAt(state, `${prefix}.name`),
      label: textAt(state, `${prefix}.label`),
      name: textAt(state, `${prefix}.name`),
      options,
    }
  })
}

export const isNamedInputBlock = (block: BlockSummary): boolean =>
  !nonInputBlockTypes.has(block.blockType) && block.name.trim() !== ''

export const earlierNamedBlocks = (
  blocks: readonly BlockSummary[],
  index: number,
): BlockSummary[] => blocks.slice(0, Math.max(index, 0)).filter(isNamedInputBlock)

export const describeBlock = (block: Pick<BlockSummary, 'label' | 'name'>): string =>
  block.label.trim() !== '' && block.label !== block.name
    ? `${block.name} (${block.label})`
    : block.name

/**
 * The index of the block in the form's `fields` list that holds the field at `path`.
 */
export const blockIndexOf = (path: string): number | undefined => {
  const [first, second] = path.split('.')
  if (first !== blocksPath || second === undefined) {
    return undefined
  }
  const index = Number(second)
  return Number.isInteger(index) && index >= 0 ? index : undefined
}

export const parentPathOf = (path: string, levels = 1): string =>
  path.split('.').slice(0, -levels).join('.')

export const sameBlocks = (
  first: readonly BlockSummary[],
  second: readonly BlockSummary[],
): boolean =>
  first.length === second.length &&
  first.every((block, position) => {
    const other = second[position]
    return (
      other !== undefined &&
      block.id === other.id &&
      block.isSaved === other.isSaved &&
      block.blockType === other.blockType &&
      block.label === other.label &&
      block.name === other.name &&
      block.options.length === other.options.length &&
      block.options.every((option, optionPosition) => {
        const otherOption = other.options[optionPosition]
        return (
          otherOption !== undefined &&
          option.id === otherOption.id &&
          option.isSaved === otherOption.isSaved &&
          option.label === otherOption.label &&
          option.value === otherOption.value
        )
      })
    )
  })

export const readBlockType = (state: FormState, blockPath: string): string => {
  const value = state[`${blockPath}.blockType`]?.value
  if (typeof value === 'string') {
    return value
  }
  const index = Number(blockPath.slice(blocksPath.length + 1))
  const row = state[blocksPath]?.rows?.[index]
  return typeof row?.blockType === 'string' ? row.blockType : ''
}

export const readText = (state: FormState, path: string): string => textAt(state, path)
