import type { ReactNode } from 'react'

import { PlainLink } from './PlainLink.js'

import './frontend.css'

export const metadata = {
  description: 'Frontend for trying the payload-forms hook.',
  title: 'payload-forms dev frontend',
}

const FrontendLayout = ({ children }: { children: ReactNode }) => (
  <html lang="en">
    <body>
      <header className="site-header">
        <PlainLink href="/forms">Forms</PlainLink>
        <PlainLink href="/admin">Admin</PlainLink>
      </header>
      <main>{children}</main>
    </body>
  </html>
)

export default FrontendLayout
