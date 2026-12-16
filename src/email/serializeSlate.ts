import { escapeHtml } from './escapeHtml.js'
import type { EmailVariable } from './replaceDoubleCurlys.js'
import { replaceDoubleCurlys } from './replaceDoubleCurlys.js'
import { sanitizeUrl } from './sanitizeUrl.js'

type SlateNode = {
  bold?: boolean
  children?: SlateNode[]
  code?: boolean
  italic?: boolean
  text?: string
  type?: string
  url?: string
}

type Variables = {
  hidden?: readonly EmailVariable[]
  visible?: readonly EmailVariable[]
}

const isSlateNode = (value: unknown): value is SlateNode =>
  typeof value === 'object' && value !== null

const simpleTags: Record<string, string> = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h5',
  h6: 'h6',
  li: 'li',
  ol: 'ol',
  quote: 'blockquote',
  ul: 'ul',
}

const serializeText = (node: SlateNode & { text: string }, variables: Variables): string => {
  let html = `<span>${replaceDoubleCurlys(escapeHtml(node.text), variables.visible, variables.hidden)}</span>`
  if (node.bold) {
    html = `<strong>${html}</strong>`
  }
  if (node.code) {
    html = `<code>${html}</code>`
  }
  if (node.italic) {
    html = `<em>${html}</em>`
  }
  return html
}

const serializeNodes = (nodes: unknown, variables: Variables): string => {
  if (!Array.isArray(nodes)) {
    return ''
  }
  return nodes
    .map((node: unknown) => {
      if (!isSlateNode(node)) {
        return ''
      }
      if (typeof node.text === 'string') {
        return serializeText({ ...node, text: node.text }, variables)
      }
      const children = serializeNodes(node.children, variables)
      const type = node.type ?? ''
      if (Object.hasOwn(simpleTags, type)) {
        const tag = simpleTags[type]
        return `<${tag}>${children}</${tag}>`
      }
      if (type === 'indent') {
        return `<p style="padding-left: 20px">${children}</p>`
      }
      if (type === 'link') {
        const href = replaceDoubleCurlys(
          node.url ?? '',
          variables.visible,
          variables.hidden,
          'raw',
        )
        return `<a href="${escapeHtml(sanitizeUrl(href))}">${children}</a>`
      }
      return `<p>${children}</p>`
    })
    .join('')
}

/**
 * Turns a Slate rich text value into email HTML and fills in `{{name}}` tokens.
 */
export const serializeSlate = (
  nodes: unknown,
  visibleVariables?: readonly EmailVariable[],
  hiddenVariables?: readonly EmailVariable[],
): string => serializeNodes(nodes, { hidden: hiddenVariables, visible: visibleVariables })
