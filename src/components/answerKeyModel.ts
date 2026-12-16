import type { AnswerKey, AnswerKeyOptionPoints } from '../types.js'

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const readOptionPoints = (raw: unknown): AnswerKeyOptionPoints[] => {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  const result: AnswerKeyOptionPoints[] = []
  for (const item of raw as unknown[]) {
    if (
      isRecord(item) &&
      typeof item.value === 'string' &&
      isFiniteNumber(item.points) &&
      !seen.has(item.value)
    ) {
      seen.add(item.value)
      result.push({ points: item.points, value: item.value })
    }
  }
  return result
}

const readCorrect = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? [...new Set((raw as unknown[]).filter((item): item is string => typeof item === 'string'))]
    : []

/**
 * Keeps the entries that are shaped like an answer key and drops the rest. The first entry of a
 * field wins, as it does on the server.
 */
export const readAnswerKeyList = (raw: unknown): AnswerKey[] => {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  const list: AnswerKey[] = []
  for (const item of raw as unknown[]) {
    if (!isRecord(item) || typeof item.field !== 'string' || seen.has(item.field)) {
      continue
    }
    seen.add(item.field)
    const entry: AnswerKey = { field: item.field }
    const correct = readCorrect(item.correct)
    if (correct.length > 0) {
      entry.correct = correct
    }
    const optionPoints = readOptionPoints(item.optionPoints)
    if (optionPoints.length > 0) {
      entry.optionPoints = optionPoints
    }
    if (isFiniteNumber(item.points)) {
      entry.points = item.points
    }
    list.push(entry)
  }
  return list
}

const isEmptyEntry = (entry: AnswerKey): boolean =>
  (entry.correct ?? []).length === 0 &&
  (entry.optionPoints ?? []).length === 0 &&
  !isFiniteNumber(entry.points)

const tidyEntry = (entry: AnswerKey): AnswerKey => {
  const tidy: AnswerKey = { field: entry.field }
  if ((entry.correct ?? []).length > 0) {
    tidy.correct = entry.correct
  }
  if ((entry.optionPoints ?? []).length > 0) {
    tidy.optionPoints = entry.optionPoints
  }
  if (isFiniteNumber(entry.points)) {
    tidy.points = entry.points
  }
  return tidy
}

const replaceEntry = (
  list: readonly AnswerKey[],
  field: string,
  change: (entry: AnswerKey) => AnswerKey,
): AnswerKey[] => {
  const existing = list.find((entry) => entry.field === field)
  if (!existing) {
    const created = change({ field })
    return isEmptyEntry(created) ? [...list] : [...list, tidyEntry(created)]
  }
  return list.flatMap((entry) => {
    if (entry !== existing) {
      return [entry]
    }
    const changed = change(entry)
    return isEmptyEntry(changed) ? [] : [tidyEntry(changed)]
  })
}

export const findAnswerKey = (list: readonly AnswerKey[], field: string): AnswerKey | undefined =>
  list.find((entry) => entry.field === field)

export const isCorrectOption = (
  list: readonly AnswerKey[],
  field: string,
  value: string,
): boolean => (findAnswerKey(list, field)?.correct ?? []).includes(value)

export const optionPointsOf = (
  list: readonly AnswerKey[],
  field: string,
  value: string,
): number | undefined =>
  (findAnswerKey(list, field)?.optionPoints ?? []).find((item) => item.value === value)?.points

export const questionPointsOf = (list: readonly AnswerKey[], field: string): number | undefined => {
  const points = findAnswerKey(list, field)?.points
  return isFiniteNumber(points) ? points : undefined
}

/**
 * Marks or unmarks a correct option. With `onlyOne` (radio and select) marking one clears the
 * others.
 */
export const withCorrectOption = (
  list: readonly AnswerKey[],
  field: string,
  value: string,
  isCorrect: boolean,
  onlyOne: boolean,
): AnswerKey[] =>
  replaceEntry(list, field, (entry) => {
    const others = (entry.correct ?? []).filter((item) => item !== value)
    if (!isCorrect) {
      return { ...entry, correct: others }
    }
    return { ...entry, correct: onlyOne ? [value] : [...others, value] }
  })

export const withOptionPoints = (
  list: readonly AnswerKey[],
  field: string,
  value: string,
  points: number | undefined,
): AnswerKey[] =>
  replaceEntry(list, field, (entry) => {
    const others = (entry.optionPoints ?? []).filter((item) => item.value !== value)
    const existingIndex = (entry.optionPoints ?? []).findIndex((item) => item.value === value)
    if (points === undefined) {
      return { ...entry, optionPoints: others }
    }
    if (existingIndex === -1) {
      return { ...entry, optionPoints: [...others, { points, value }] }
    }
    return {
      ...entry,
      optionPoints: (entry.optionPoints ?? []).map((item) =>
        item.value === value ? { points, value } : item,
      ),
    }
  })

export const withQuestionPoints = (
  list: readonly AnswerKey[],
  field: string,
  points: number | undefined,
): AnswerKey[] =>
  replaceEntry(list, field, (entry) => {
    const { points: _previous, ...rest } = entry
    return points === undefined ? rest : { ...rest, points }
  })

/**
 * Moves the key of a renamed question to its new name. Nothing moves when the new name already
 * has a key.
 */
export const withRenamedQuestion = (
  list: readonly AnswerKey[],
  from: string,
  to: string,
): AnswerKey[] => {
  if (from === to || !list.some((entry) => entry.field === from)) {
    return [...list]
  }
  if (list.some((entry) => entry.field === to)) {
    return [...list]
  }
  return list.map((entry) => (entry.field === from ? { ...entry, field: to } : entry))
}

/**
 * Gives a copied question its own key, a copy of the original's. Nothing is copied when the new
 * name already has a key.
 */
export const withCopiedQuestion = (
  list: readonly AnswerKey[],
  from: string,
  to: string,
): AnswerKey[] => {
  const source = list.find((entry) => entry.field === from)
  if (from === to || !source || list.some((entry) => entry.field === to)) {
    return [...list]
  }
  return [...list, { ...source, field: to }]
}

/**
 * Gives a copied option value the points of the original and, when `copyCorrect` is set, its
 * correct mark. Nothing is copied for a value that already has a key.
 */
export const withCopiedOption = (
  list: readonly AnswerKey[],
  field: string,
  from: string,
  to: string,
  copyCorrect: boolean,
): AnswerKey[] => {
  if (from === to) {
    return [...list]
  }
  return list.map((entry) => {
    if (entry.field !== field) {
      return entry
    }
    const correct = entry.correct ?? []
    const optionPoints = entry.optionPoints ?? []
    const hasTarget = correct.includes(to) || optionPoints.some((item) => item.value === to)
    if (hasTarget) {
      return entry
    }
    const sourcePoints = optionPoints.find((item) => item.value === from)
    return tidyEntry({
      ...entry,
      correct: copyCorrect && correct.includes(from) ? [...correct, to] : correct,
      optionPoints: sourcePoints
        ? [...optionPoints, { points: sourcePoints.points, value: to }]
        : optionPoints,
    })
  })
}

/**
 * Moves the key of a renamed option value. Nothing moves when the new value already has a key.
 */
export const withRenamedOption = (
  list: readonly AnswerKey[],
  field: string,
  from: string,
  to: string,
): AnswerKey[] => {
  if (from === to) {
    return [...list]
  }
  return list.map((entry) => {
    if (entry.field !== field) {
      return entry
    }
    const correct = entry.correct ?? []
    const optionPoints = entry.optionPoints ?? []
    const hasTarget = correct.includes(to) || optionPoints.some((item) => item.value === to)
    if (hasTarget) {
      return entry
    }
    return tidyEntry({
      ...entry,
      correct: correct.map((item) => (item === from ? to : item)),
      optionPoints: optionPoints.map((item) =>
        item.value === from ? { points: item.points, value: to } : item,
      ),
    })
  })
}

/**
 * Drops the entries of questions that no longer exist, and the correct values and option points
 * of options that no longer exist. `structure` maps each question name to its option values.
 */
export const pruneAnswerKeys = (
  list: readonly AnswerKey[],
  structure: ReadonlyMap<string, ReadonlySet<string>>,
): AnswerKey[] => {
  const seen = new Set<string>()
  const pruned: AnswerKey[] = []
  for (const entry of list) {
    const values = structure.get(entry.field)
    if (!values || seen.has(entry.field)) {
      continue
    }
    seen.add(entry.field)
    const next = tidyEntry({
      ...entry,
      correct: (entry.correct ?? []).filter((item) => values.has(item)),
      optionPoints: (entry.optionPoints ?? []).filter((item) => values.has(item.value)),
    })
    if (!isEmptyEntry(next)) {
      pruned.push(next)
    }
  }
  return pruned
}

export const sameAnswerKeys = (
  first: readonly AnswerKey[],
  second: readonly AnswerKey[],
): boolean => JSON.stringify(first) === JSON.stringify(second)
