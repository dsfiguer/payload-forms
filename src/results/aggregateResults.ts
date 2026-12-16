import { isString, parseBoolean, parseChoiceList, parseNumber } from '../engine/answerValues.js'
import { readAnswerKeys } from '../engine/scoreAnswers.js'
import type { FormBlock, FormType } from '../types.js'

export type SubmissionRow = {
  result?: null | {
    outcome?: null | { title?: null | string }
    passed?: boolean | null
    percentage?: null | number
  }
  submissionData?: null | { field?: null | string; value?: null | string }[]
}

export type ResultsSetup = {
  /** The form's `answerKeys` json, as stored. Absent when the user may not read it. */
  answerKeys: unknown
  blocks: readonly FormBlock[]
  formType: FormType | null | undefined
}

export type ResultsInput = ResultsSetup & {
  /** Submissions, newest first. */
  rows: readonly SubmissionRow[]
}

export type OptionCount = {
  correct: boolean
  count: number
  /** The option no longer exists in the form; counted under the value it was stored with. */
  isRemoved: boolean
  label: string
  percent: number
  value: string
}

type QuestionBase = {
  /** Submissions that answered this question. An unchecked checkbox is not an answer. */
  answered: number
  field: string
  label: string
}

export type ChoiceQuestionSummary = QuestionBase & {
  kind: 'choice'
  options: OptionCount[]
}

export type NumberQuestionSummary = QuestionBase & {
  average: null | number
  kind: 'number'
  max: null | number
  min: null | number
}

export type CheckboxQuestionSummary = QuestionBase & {
  checked: number
  checkedPercent: number
  kind: 'checkbox'
  unchecked: number
  uncheckedPercent: number
}

export type TextQuestionSummary = QuestionBase & {
  kind: 'text'
  latest: string[]
}

export type QuestionSummary =
  | CheckboxQuestionSummary
  | ChoiceQuestionSummary
  | NumberQuestionSummary
  | TextQuestionSummary

export type OutcomeCount = {
  count: number
  title: string
}

export type ResultsTotals = {
  averagePercentage: null | number
  /** Outcome titles with the number of submissions that got each. Assessments only. */
  outcomes: OutcomeCount[]
  /** Submissions that passed. Quizzes only; null without any `passed` value. */
  passed: null | number
  /** Submissions with a `passed` value: the number `passed` is counted out of. */
  passable: number
  /** Submissions that carry a score. */
  scored: number
  submissions: number
}

export type ResultsSummary = {
  questions: QuestionSummary[]
  totals: ResultsTotals
}

export const latestAnswerCount = 5

const maxLatestAnswerLength = 1000

const choiceBlockTypes: ReadonlySet<string> = new Set(['multiSelect', 'radio', 'select'])
const numberBlockTypes: ReadonlySet<string> = new Set(['number', 'scale'])
const skippedBlockTypes: ReadonlySet<string> = new Set(['message', 'step'])

const roundTo = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const percentOf = (count: number, total: number): number =>
  total === 0 ? 0 : roundTo((count / total) * 100, 2)

const sortedByCountDescending = <Item extends { count: number }>(items: Item[]): Item[] => {
  // The lib target is ES2022, which has no toSorted. The caller passes a fresh array.
  // oxlint-disable-next-line unicorn/no-array-sort
  return items.sort((first, second) => second.count - first.count)
}

const answersOf = (row: SubmissionRow): Map<string, string> => {
  const answers = new Map<string, string>()
  for (const entry of Array.isArray(row.submissionData) ? row.submissionData : []) {
    if (isString(entry?.field) && isString(entry.value) && !answers.has(entry.field)) {
      answers.set(entry.field, entry.value)
    }
  }
  return answers
}

const choicesOf = (block: FormBlock, raw: string): string[] => {
  if (block.blockType === 'multiSelect') {
    const list = parseChoiceList(raw) ?? [raw]
    return [...new Set(list.filter((value) => value.trim() !== ''))]
  }
  return raw.trim() === '' ? [] : [raw]
}

type NamedBlock = FormBlock & { name: string }

type QuestionTally = {
  add: (answers: ReadonlyMap<string, string>) => void
  summary: () => QuestionSummary
}

const tallyChoice = (
  block: NamedBlock,
  label: string,
  correctValues: readonly string[],
): QuestionTally => {
  const counts = new Map<string, number>()
  let answered = 0
  return {
    add: (row) => {
      const raw = row.get(block.name)
      const chosen = raw === undefined ? [] : choicesOf(block, raw)
      if (chosen.length === 0) {
        return
      }
      answered += 1
      for (const value of chosen) {
        counts.set(value, (counts.get(value) ?? 0) + 1)
      }
    },
    summary: () => {
      const known = new Set<string>()
      const options: OptionCount[] = []
      for (const option of block.options ?? []) {
        if (typeof option?.value !== 'string' || known.has(option.value)) {
          continue
        }
        known.add(option.value)
        const count = counts.get(option.value) ?? 0
        options.push({
          correct: correctValues.includes(option.value),
          count,
          isRemoved: false,
          label: option.label?.trim() ? option.label : option.value,
          percent: percentOf(count, answered),
          value: option.value,
        })
      }
      const removed = sortedByCountDescending(
        [...counts.entries()]
          .filter(([value]) => !known.has(value))
          .map(([value, count]) => ({ count, value })),
      )
      for (const { count, value } of removed) {
        options.push({
          correct: false,
          count,
          isRemoved: true,
          label: value,
          percent: percentOf(count, answered),
          value,
        })
      }
      return { answered, field: block.name, kind: 'choice', label, options }
    },
  }
}

const tallyNumber = (block: NamedBlock, label: string): QuestionTally => {
  let count = 0
  let sum = 0
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  return {
    add: (row) => {
      const raw = row.get(block.name)
      const parsed = raw === undefined ? undefined : parseNumber(raw)
      if (parsed !== undefined) {
        count += 1
        sum += parsed
        min = Math.min(min, parsed)
        max = Math.max(max, parsed)
      }
    },
    summary: () => ({
      answered: count,
      average: count === 0 ? null : roundTo(sum / count, 2),
      field: block.name,
      kind: 'number',
      label,
      max: count === 0 ? null : max,
      min: count === 0 ? null : min,
    }),
  }
}

const tallyCheckbox = (block: NamedBlock, label: string): QuestionTally => {
  let checked = 0
  let unchecked = 0
  return {
    add: (row) => {
      const raw = row.get(block.name)
      const parsed = raw === undefined ? undefined : parseBoolean(raw.trim())
      if (parsed === true) {
        checked += 1
      } else if (parsed === false) {
        unchecked += 1
      }
    },
    summary: () => {
      const sent = checked + unchecked
      return {
        answered: checked,
        checked,
        checkedPercent: percentOf(checked, sent),
        field: block.name,
        kind: 'checkbox',
        label,
        unchecked,
        uncheckedPercent: percentOf(unchecked, sent),
      }
    },
  }
}

const tallyText = (block: NamedBlock, label: string): QuestionTally => {
  let answered = 0
  const latest: string[] = []
  return {
    add: (row) => {
      const raw = row.get(block.name)
      if (raw === undefined || raw.trim() === '') {
        return
      }
      answered += 1
      if (latest.length < latestAnswerCount) {
        latest.push(raw.slice(0, maxLatestAnswerLength))
      }
    },
    summary: () => ({ answered, field: block.name, kind: 'text', label, latest: [...latest] }),
  }
}

const tallyTotals = (formType: FormType | null | undefined) => {
  let percentageCount = 0
  let percentageSum = 0
  let passed = 0
  let passable = 0
  let submissions = 0
  const outcomes = new Map<string, number>()
  return {
    add: (row: SubmissionRow) => {
      submissions += 1
      const result = row.result
      if (!result) {
        return
      }
      if (typeof result.percentage === 'number' && Number.isFinite(result.percentage)) {
        percentageCount += 1
        percentageSum += result.percentage
      }
      if (typeof result.passed === 'boolean') {
        passable += 1
        passed += result.passed ? 1 : 0
      }
      const title = result.outcome?.title
      if (isString(title) && title.trim() !== '') {
        outcomes.set(title, (outcomes.get(title) ?? 0) + 1)
      }
    },
    summary: (): ResultsTotals => ({
      averagePercentage:
        percentageCount === 0 ? null : roundTo(percentageSum / percentageCount, 2),
      outcomes:
        formType === 'assessment'
          ? sortedByCountDescending(
              [...outcomes.entries()].map(([title, count]) => ({ count, title })),
            )
          : [],
      passable,
      passed: formType === 'quiz' && passable > 0 ? passed : null,
      scored: percentageCount,
      submissions,
    }),
  }
}

export type ResultsAccumulator = {
  /** Counts a page of submissions, newest first. Pages must come in that order. */
  addRows: (rows: readonly SubmissionRow[]) => void
  summary: () => ResultsSummary
}

/**
 * Counts submissions as they arrive, keeping only counters and the latest answers, so a form
 * with many submissions never holds them all. Pure: no I/O, no access checks.
 */
export const createResultsAccumulator = (setup: ResultsSetup): ResultsAccumulator => {
  const answerKeys = readAnswerKeys(setup.answerKeys)
  const tallies: QuestionTally[] = []
  const seen = new Set<string>()

  for (const block of setup.blocks) {
    const name = block.name
    if (
      skippedBlockTypes.has(block.blockType) ||
      typeof name !== 'string' ||
      name === '' ||
      seen.has(name)
    ) {
      continue
    }
    seen.add(name)
    const named = { ...block, name }
    const label = block.label?.trim() ? block.label : name
    if (choiceBlockTypes.has(block.blockType)) {
      const correct = setup.formType === 'quiz' ? (answerKeys.get(name)?.correct ?? []) : []
      tallies.push(tallyChoice(named, label, correct))
    } else if (numberBlockTypes.has(block.blockType)) {
      tallies.push(tallyNumber(named, label))
    } else if (block.blockType === 'checkbox') {
      tallies.push(tallyCheckbox(named, label))
    } else {
      tallies.push(tallyText(named, label))
    }
  }
  const totals = tallyTotals(setup.formType)

  return {
    addRows: (rows) => {
      for (const row of rows) {
        const answers = answersOf(row)
        totals.add(row)
        for (const tally of tallies) {
          tally.add(answers)
        }
      }
    },
    summary: () => ({
      questions: tallies.map((tally) => tally.summary()),
      totals: totals.summary(),
    }),
  }
}

/**
 * Totals and per-question counts over submission rows. Percentages are of the submissions that
 * answered the question; for a checkbox, of those that sent true or false.
 */
export const aggregateResults = (input: ResultsInput): ResultsSummary => {
  const accumulator = createResultsAccumulator(input)
  accumulator.addRows(input.rows)
  return accumulator.summary()
}
