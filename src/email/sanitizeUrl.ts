const allowedProtocols = new Set(['http', 'https', 'mailto', 'tel'])

/**
 * Keeps http, https, mailto, tel, relative and fragment links. Any other protocol, such as
 * `javascript:` or `data:`, becomes `#`.
 */
export const sanitizeUrl = (url: string): string => {
  if (!url) {
    return ''
  }
  let cleaned = ''
  for (const character of url.trim()) {
    const code = character.codePointAt(0) ?? 0
    if (code > 0x1f && code !== 0x7f) {
      cleaned += character
    }
  }
  if (cleaned.startsWith('#') || cleaned.startsWith('/') || cleaned.startsWith('./')) {
    return cleaned
  }
  const protocol = /^([a-z][a-z0-9+\-.]*):(?=.)/i.exec(cleaned)?.[1]
  return protocol !== undefined && !allowedProtocols.has(protocol.toLowerCase()) ? '#' : cleaned
}
