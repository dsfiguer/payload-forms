import type { ReactNode } from 'react'

// A full page load on purpose: /admin has its own root layout, and next/link's default export
// does not type-check under NodeNext.
export const PlainLink = ({ children, href }: { children: ReactNode; href: string }) => (
  // oxlint-disable-next-line next/no-html-link-for-pages
  <a href={href}>{children}</a>
)
