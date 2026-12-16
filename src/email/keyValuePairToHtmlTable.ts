import { escapeHtml } from './escapeHtml.js'

export const keyValuePairToHtmlTable = (pairs: Record<string, string>): string => {
  let htmlTable = '<table>'

  for (const [key, value] of Object.entries(pairs)) {
    htmlTable += `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(value)}</td></tr>`
  }

  htmlTable += '</table>'
  return htmlTable
}
