import type { AnswerKey } from '../types.js'
import { pruneAnswerKeys, withRenamedOption, withRenamedQuestion } from './answerKeyModel.js'
import type { BlockSummary } from './formBlocks.js'
import { isNamedInputBlock } from './formBlocks.js'

/**
 * Names and values as they were last filled in. While an editor clears a name to type a new one,
 * the old name stays, so the key can follow the rename.
 */
export const withLastFilledNames = (
  blocks: readonly BlockSummary[],
  previous: readonly BlockSummary[],
): BlockSummary[] => {
  const previousById = new Map(previous.map((block) => [block.id, block]))
  return blocks.map((block) => {
    const before = previousById.get(block.id)
    const beforeOptions = new Map((before?.options ?? []).map((option) => [option.id, option]))
    return {
      ...block,
      name: block.name.trim() === '' ? (before?.name ?? '') : block.name,
      options: block.options.map((option) => ({
        ...option,
        value:
          option.value.trim() === '' ? (beforeOptions.get(option.id)?.value ?? '') : option.value,
      })),
    }
  })
}

export const structureSignature = (blocks: readonly BlockSummary[]): string =>
  JSON.stringify(blocks.map((block) => [block.name, block.options.map((option) => option.value)]))

const structureOf = (blocks: readonly BlockSummary[]): Map<string, Set<string>> => {
  const structure = new Map<string, Set<string>>()
  for (const block of blocks.filter(isNamedInputBlock)) {
    const values = structure.get(block.name) ?? new Set<string>()
    for (const option of block.options) {
      if (option.value.trim() !== '') {
        values.add(option.value)
      }
    }
    structure.set(block.name, values)
  }
  return structure
}

/**
 * Carries the keys of renamed questions and option values along, and drops keys of questions and
 * options that are gone. `previous` and `current` come from `withLastFilledNames`.
 */
export const syncAnswerKeys = (
  entries: AnswerKey[],
  previous: readonly BlockSummary[],
  current: readonly BlockSummary[],
): AnswerKey[] => {
  const previousById = new Map(previous.map((block) => [block.id, block]))
  let next = entries
  for (const block of current) {
    const before = previousById.get(block.id)
    if (!before) {
      continue
    }
    const isNameTaken = current.some((other) => other.id !== block.id && other.name === block.name)
    if (block.name !== '' && before.name !== '' && block.name !== before.name && !isNameTaken) {
      next = withRenamedQuestion(next, before.name, block.name)
    }
    const beforeOptions = new Map(before.options.map((option) => [option.id, option]))
    for (const option of block.options) {
      const beforeValue = beforeOptions.get(option.id)?.value
      const isValueTaken = block.options.some(
        (other) => other.id !== option.id && other.value === option.value,
      )
      if (
        beforeValue !== undefined &&
        beforeValue !== '' &&
        option.value !== '' &&
        option.value !== beforeValue &&
        !isValueTaken
      ) {
        next = withRenamedOption(next, block.name, beforeValue, option.value)
      }
    }
  }
  return pruneAnswerKeys(next, structureOf(current))
}
