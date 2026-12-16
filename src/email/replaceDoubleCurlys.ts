import { escapeHtml } from './escapeHtml.js'
import { keyValuePairToHtmlTable } from './keyValuePairToHtmlTable.js'

export type EmailVariable = {
  field: string
  value: string
}

/**
 * Replaces `{{name}}` with the escaped value of the variable with that name, `{{*}}` with every
 * variable and `{{*:table}}` with every variable as a table. `hidden` variables are found by name
 * but left out of `{{*}}` and `{{*:table}}`. A name nothing matches is left as its bare name.
 */
export const replaceDoubleCurlys = (
  text: string,
  variables?: readonly EmailVariable[],
  hidden: readonly EmailVariable[] = [],
): string => {
  if (!text || !variables) {
    return text
  }
  return text.replaceAll(/\{\{(.+?)\}\}/g, (_, variable: string) => {
    if (variable === '*') {
      return variables
        .map(({ field, value }) => `${escapeHtml(field)} : ${escapeHtml(value)}`)
        .join(' <br /> ')
    }
    if (variable === '*:table') {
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
        return escapeHtml(found.value)
      }
    }
    return variable
  })
}
