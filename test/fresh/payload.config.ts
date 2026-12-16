import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { formsPlugin } from '@dsfiguer/payload-forms'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig } from 'payload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [{ slug: 'posts', fields: [] }],
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URI || process.env.DATABASE_URL || 'file:./fresh.db' },
  }),
  editor: lexicalEditor(),
  plugins: [formsPlugin()],
  secret: process.env.PAYLOAD_SECRET || 'fresh-install-secret',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
