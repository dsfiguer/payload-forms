import type { AnswerKey } from '../types.js'
import {
  pruneAnswerKeys,
  sameAnswerKeys,
  withCopiedOption,
  withCopiedQuestion,
  withRenamedOption,
  withRenamedQuestion,
} from './answerKeyModel.js'
import type { BlockOption, BlockSummary } from './formBlocks.js'
import { isNamedInputBlock, singleChoiceBlockTypes } from './formBlocks.js'

/**
 * An option as `syncAnswerKeys` tracks it. `copyOf` is set while a duplicated option has no value
 * of its own yet: the value it was copied from.
 */
export type TrackedOption = BlockOption & { copyOf?: string }

/**
 * A block as `syncAnswerKeys` tracks it. `copyOf` is set while a duplicated question has no name
 * of its own yet: the name it was copied from.
 */
export type TrackedBlock = Omit<BlockSummary, 'options'> & {
  copyOf?: string
  options: TrackedOption[]
}

type Resolved = { copyOf?: string; text: string }

/**
 * An empty text or one that equals a sibling's counts as not filled in: the last unique text stays.
 * A row with no earlier text that collides (a duplicated row) remembers what it was copied from.
 */
const resolveText = (
  raw: string,
  isUnique: boolean,
  before: Resolved | undefined,
): Resolved => {
  if (raw.trim() !== '' && (isUnique || raw === before?.text)) {
    return { text: raw }
  }
  if (before) {
    return before.copyOf === undefined
      ? { text: before.text }
      : { copyOf: before.copyOf, text: before.text }
  }
  return raw.trim() === '' ? { text: '' } : { copyOf: raw, text: '' }
}

/**
 * Names and values as they were last filled in and unique. While an editor clears a name to type
 * a new one, or types one that another question already has, the old name stays, so the key can
 * follow the rename once the name is good.
 */
export const withLastFilledNames = (
  blocks: readonly BlockSummary[],
  previous: readonly TrackedBlock[],
): TrackedBlock[] => {
  const previousById = new Map(previous.map((block) => [block.id, block]))
  return blocks.map((block) => {
    const before = previousById.get(block.id)
    const name = resolveText(
      block.name,
      !blocks.some((other) => other.id !== block.id && other.name === block.name),
      before ? { copyOf: before.copyOf, text: before.name } : undefined,
    )
    const beforeOptions = new Map((before?.options ?? []).map((option) => [option.id, option]))
    const options = block.options.map((option): TrackedOption => {
      const beforeOption = beforeOptions.get(option.id)
      const value = resolveText(
        option.value,
        !block.options.some((other) => other.id !== option.id && other.value === option.value),
        beforeOption ? { copyOf: beforeOption.copyOf, text: beforeOption.value } : undefined,
      )
      return {
        ...option,
        ...(value.copyOf === undefined ? {} : { copyOf: value.copyOf }),
        value: value.text,
      }
    })
    return {
      ...block,
      ...(name.copyOf === undefined ? {} : { copyOf: name.copyOf }),
      name: name.text,
      options,
    }
  })
}

export const structureSignature = (blocks: readonly TrackedBlock[]): string =>
  JSON.stringify(
    blocks.map((block) => [
      block.name,
      block.copyOf,
      block.options.map((option) => [option.value, option.copyOf]),
    ]),
  )

const structureOf = (blocks: readonly TrackedBlock[]): Map<string, Set<string>> => {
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
 * Applies renames one after another. A rename whose target is still taken waits until the rename
 * that frees it has run, so two questions can swap a name in one change.
 */
const applyRenames = <Rename>(
  entries: AnswerKey[],
  renames: readonly Rename[],
  apply: (list: AnswerKey[], rename: Rename) => AnswerKey[],
): AnswerKey[] => {
  let next = entries
  let pending = [...renames]
  while (pending.length > 0) {
    const waiting: Rename[] = []
    let hasProgress = false
    for (const rename of pending) {
      const changed = apply(next, rename)
      if (sameAnswerKeys(changed, next)) {
        waiting.push(rename)
      } else {
        next = changed
        hasProgress = true
      }
    }
    if (!hasProgress) {
      break
    }
    pending = waiting
  }
  return next
}

type QuestionChange = { from: string; to: string }
type OptionChange = QuestionChange & { copyCorrect: boolean; field: string }

/**
 * Carries the keys of renamed questions and option values along, gives a duplicated question or
 * option a copy of the original's key once it has a name of its own, and drops keys of questions
 * and options that are gone. `previous` and `current` come from `withLastFilledNames`.
 */
export const syncAnswerKeys = (
  entries: AnswerKey[],
  previous: readonly TrackedBlock[],
  current: readonly TrackedBlock[],
): AnswerKey[] => {
  const previousById = new Map(previous.map((block) => [block.id, block]))
  const questionCopies: QuestionChange[] = []
  const questionRenames: QuestionChange[] = []
  const optionCopies: OptionChange[] = []
  const optionRenames: OptionChange[] = []

  for (const block of current) {
    const before = previousById.get(block.id)
    if (!before) {
      continue
    }
    const isNameTaken = current.some((other) => other.id !== block.id && other.name === block.name)
    if (block.name !== '' && block.name !== before.name && !isNameTaken) {
      if (before.name !== '') {
        questionRenames.push({ from: before.name, to: block.name })
      } else if (before.copyOf !== undefined) {
        questionCopies.push({ from: before.copyOf, to: block.name })
      }
    }
    if (block.name === '') {
      continue
    }
    const beforeOptions = new Map(before.options.map((option) => [option.id, option]))
    const copyCorrect = !singleChoiceBlockTypes.has(block.blockType)
    for (const option of block.options) {
      const beforeOption = beforeOptions.get(option.id)
      const isValueTaken = block.options.some(
        (other) => other.id !== option.id && other.value === option.value,
      )
      if (
        !beforeOption ||
        option.value === '' ||
        option.value === beforeOption.value ||
        isValueTaken
      ) {
        continue
      }
      if (beforeOption.value !== '') {
        optionRenames.push({
          copyCorrect,
          field: block.name,
          from: beforeOption.value,
          to: option.value,
        })
      } else if (beforeOption.copyOf !== undefined) {
        optionCopies.push({
          copyCorrect,
          field: block.name,
          from: beforeOption.copyOf,
          to: option.value,
        })
      }
    }
  }

  let next = entries
  for (const copy of questionCopies) {
    next = withCopiedQuestion(next, copy.from, copy.to)
  }
  next = applyRenames(next, questionRenames, (list, rename) =>
    withRenamedQuestion(list, rename.from, rename.to),
  )
  for (const copy of optionCopies) {
    next = withCopiedOption(next, copy.field, copy.from, copy.to, copy.copyCorrect)
  }
  next = applyRenames(next, optionRenames, (list, rename) =>
    withRenamedOption(list, rename.field, rename.from, rename.to),
  )
  return pruneAnswerKeys(next, structureOf(current))
}
