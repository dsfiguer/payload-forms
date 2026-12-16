import { escapeHtml } from './escapeHtml.js'
import { keyValuePairToHtmlTable } from './keyValuePairToHtmlTable.js'

export type EmailVariable = {
  field: string
  value: string
}

/**
 * Where the text goes. `html` escapes values for an email body. `raw` leaves values as they are,
 * for a caller that escapes once itself. `header` is for subject lines: no escaping and no line
 * breaks anywhere. `address` is `header` and also takes the characters that separate or wrap
 * addresses out of each value, so a value adds at most one address.
 */
export type ReplaceMode = 'address' | 'header' | 'html' | 'raw'

const lineBreaks = /[\n\r]/g
const addressSeparators = /[\n\r,;<>"]/g

const formatValue = (value: string, mode: ReplaceMode): string => {
  if (mode === 'address') {
    return value.replaceAll(addressSeparators, '')
  }
  if (mode === 'header') {
    return value.replaceAll(lineBreaks, '')
  }
  return mode === 'html' ? escapeHtml(value) : value
}

const listSeparator = (mode: ReplaceMode): string => (mode === 'html' ? ' <br /> ' : ' | ')

const fillTokens = (
  text: string,
  variables: readonly EmailVariable[],
  hidden: readonly EmailVariable[],
  mode: ReplaceMode,
): string =>
  text.replaceAll(/\{\{(.+?)\}\}/g, (_, variable: string) => {
    if (variable === '*') {
      return variables
        .map(
          ({ field, value }) => `${formatValue(field, mode)} : ${formatValue(value, mode)}`,
        )
        .join(listSeparator(mode))
    }
    if (variable === '*:table') {
      if (mode !== 'html') {
        return fillTokens('{{*}}', variables, hidden, mode)
      }
      const pairs: Record<string, string> = {}
      for (const { field, value } of variables) {
        pairs[field] = value
      }
      return keyValuePairToHtmlTable(pairs)
    }
    if (!variable.includes('*')) {
      const found =
        variables.find(({ field }) => field === variable) ??
        hidden.find(({ field }) => field === variable)
      if (found) {
        return formatValue(found.value, mode)
      }
    }
    return variable
  })

/**
 * Replaces `{{name}}` with the value of the variable with that name, `{{*}}` with every variable
 * and `{{*:table}}` with every variable as a table (a plain list outside `html`). `hidden`
 * variables are found by name but left out of `{{*}}` and `{{*:table}}`. A name nothing matches
 * is left as its bare name. `mode` says how values are escaped; it is `html` by default.
 */
export const replaceDoubleCurlys = (
  text: string,
  variables?: readonly EmailVariable[],
  hidden: readonly EmailVariable[] = [],
  mode: ReplaceMode = 'html',
): string => {
  if (!text || !variables) {
    return text
  }
  const filled = fillTokens(text, variables, hidden, mode)
  return mode === 'address' || mode === 'header' ? filled.replaceAll(lineBreaks, '') : filled
}
