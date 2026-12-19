const maximumLength = 50

export const fieldNameFallback = 'field'
export const optionValueFallback = 'option'

/**
 * Turns a label into a name or option value: Unicode NFKD, combining marks dropped, lowercase,
 * every run of characters outside `a-z0-9` becomes `_`, edges trimmed, at most 50 characters.
 * An empty result becomes `fallback`. The admin and the server both use this one rule.
 */
export const toGeneratedName = (label: string, fallback: string): string => {
  const base = label
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, maximumLength)
    .replace(/_$/, '')
  return base === '' ? fallback : base
}

const withSuffix = (base: string, suffix: number): string => {
  const ending = `_${suffix}`
  return `${base.slice(0, maximumLength - ending.length).replace(/_$/, '')}${ending}`
}

/**
 * `base`, or `base_2`, `base_3`, ... when `taken` already holds it. The suffix counts toward the
 * 50-character limit, so a long base is cut to make room for it.
 */
export const uniqueName = (base: string, taken: Iterable<string>): string => {
  const used = new Set(taken)
  if (!used.has(base)) {
    return base
  }
  let suffix = 2
  while (used.has(withSuffix(base, suffix))) {
    suffix += 1
  }
  return withSuffix(base, suffix)
}

export type GeneratedValueInput = {
  fallback: string
  /** The saved value was not empty when the form loaded. */
  isSaved: boolean
  label: string
  /**
   * Names or values to avoid. For an unsaved value: every saved one in the form and the earlier
   * ones. For a saved value: the earlier saved ones only.
   */
  taken: readonly string[]
  value: string
}

/**
 * What a generated name or option value should be right now. A saved value stays, unless an
 * earlier one repeats it. An unsaved value follows the label, and stays empty while the label is.
 */
export const resolveGeneratedValue = ({
  fallback,
  isSaved,
  label,
  taken,
  value,
}: GeneratedValueInput): string => {
  const hasLabel = label.trim() !== ''
  if (value !== '' && taken.includes(value)) {
    return uniqueName(hasLabel ? toGeneratedName(label, fallback) : value, taken)
  }
  if (isSaved) {
    return value
  }
  return hasLabel ? uniqueName(toGeneratedName(label, fallback), taken) : ''
}
