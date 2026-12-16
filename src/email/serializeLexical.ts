import { escapeHtml } from './escapeHtml.js'
import type { EmailVariable } from './replaceDoubleCurlys.js'
import { replaceDoubleCurlys } from './replaceDoubleCurlys.js'
import { sanitizeUrl } from './sanitizeUrl.js'

type LexicalNode = {
  [key: string]: unknown
  children?: LexicalNode[]
  type?: string
}

type Variables = {
  hidden?: readonly EmailVariable[]
  visible?: readonly EmailVariable[]
}

const headingTags = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const textAlignments = new Set(['center', 'end', 'justify', 'left', 'right', 'start'])
const listTags = new Set(['ol', 'ul'])
const listTypes = new Set(['bullet', 'check', 'number'])

const formatBold = 1
const formatItalic = 1 << 1
const formatStrikethrough = 1 << 2
const formatUnderline = 1 << 3
const formatCode = 1 << 4
const formatSubscript = 1 << 5
const formatSuperscript = 1 << 6

const isNode = (value: unknown): value is LexicalNode => typeof value === 'object' && value !== null

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '')

const blockStyle = (node: LexicalNode): string => {
  const style = [
    typeof node.format === 'string' && textAlignments.has(node.format)
      ? `text-align: ${node.format};`
      : '',
    typeof node.indent === 'number' && node.indent > 0
      ? `padding-inline-start: ${node.indent * 40}px;`
      : '',
  ]
    .filter(Boolean)
    .join(' ')
  return style ? ` style='${style}'` : ''
}

const serializeText = (node: LexicalNode, variables: Variables): string => {
  let html = replaceDoubleCurlys(escapeHtml(textOf(node.text)), variables.visible, variables.hidden)
  const format = typeof node.format === 'number' ? node.format : 0
  if (format & formatBold) {
    html = `<strong>${html}</strong>`
  }
  if (format & formatItalic) {
    html = `<em>${html}</em>`
  }
  if (format & formatStrikethrough) {
    html = `<span style="text-decoration: line-through">${html}</span>`
  }
  if (format & formatUnderline) {
    html = `<span style="text-decoration: underline">${html}</span>`
  }
  if (format & formatCode) {
    html = `<code>${html}</code>`
  }
  if (format & formatSubscript) {
    html = `<sub>${html}</sub>`
  }
  if (format & formatSuperscript) {
    html = `<sup>${html}</sup>`
  }
  return html
}

const serializeLink = (node: LexicalNode, children: string, variables: Variables): string => {
  const fields = isNode(node.fields) ? node.fields : {}
  let href = '' as string
  if (fields.linkType === 'custom') {
    href = textOf(fields.url)
  } else if (isNode(fields.doc) && isNode(fields.doc.value)) {
    const { id } = fields.doc.value
    href = typeof id === 'string' || typeof id === 'number' ? String(id) : ''
  }
  href = replaceDoubleCurlys(href, variables.visible, variables.hidden, 'raw')
  const target = fields.newTab ? ' rel="noopener noreferrer" target="_blank"' : ''
  return `<a href="${escapeHtml(sanitizeUrl(href))}"${target}>${children}</a>`
}

const serializeListItem = (
  node: LexicalNode,
  children: string,
  parentListType: string | undefined,
): string => {
  const value = Number.isFinite(Number(node.value)) ? Number(node.value) : 1
  if (parentListType === 'check') {
    const state = node.checked
      ? 'list-item-checkbox list-item-checkbox-checked'
      : 'list-item-checkbox list-item-checkbox-unchecked'
    return `<li aria-checked="${node.checked ? 'true' : 'false'}" class="${state}" role="checkbox" tabIndex="-1" value="${value}">${children}</li>`
  }
  return `<li value="${value}">${children}</li>`
}

const serializeNodes = (nodes: unknown, variables: Variables, parentListType?: string): string => {
  if (!Array.isArray(nodes)) {
    return ''
  }
  return (nodes as unknown[])
    .map((node) => {
      if (!isNode(node)) {
        return ''
      }
      switch (node.type) {
        case 'autolink':
        case 'link': {
          return serializeLink(node, serializeNodes(node.children, variables), variables)
        }
        case 'heading': {
          const tag = headingTags.has(String(node.tag)) ? String(node.tag) : 'h1'
          return `<${tag}${blockStyle(node)}>${serializeNodes(node.children, variables)}</${tag}>`
        }
        case 'linebreak': {
          return '<br>'
        }
        case 'list': {
          const tag = listTags.has(String(node.tag)) ? String(node.tag) : 'ul'
          const listType = listTypes.has(String(node.listType)) ? String(node.listType) : 'bullet'
          return `<${tag} class="${listType}">${serializeNodes(node.children, variables, listType)}</${tag}>`
        }
        case 'listitem': {
          return serializeListItem(node, serializeNodes(node.children, variables), parentListType)
        }
        case 'paragraph': {
          return `<p>${serializeNodes(node.children, variables)}</p>`
        }
        case 'quote': {
          return `<blockquote${blockStyle(node)}>${serializeNodes(node.children, variables)}</blockquote>`
        }
        case 'text': {
          return serializeText(node, variables)
        }
        default: {
          return '<span>unknown node</span>'
        }
      }
    })
    .join('')
}

/**
 * Turns a Lexical rich text value into email HTML and fills in `{{name}}` tokens.
 */
export const serializeLexical = (
  value: unknown,
  visibleVariables?: readonly EmailVariable[],
  hiddenVariables?: readonly EmailVariable[],
): string => {
  const root = isNode(value) ? value.root : undefined
  return isNode(root)
    ? serializeNodes(root.children, { hidden: hiddenVariables, visible: visibleVariables })
    : ''
}
