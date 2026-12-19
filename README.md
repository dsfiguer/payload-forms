# `@dsfiguer/payload-forms`

A form builder for Payload CMS that keeps the official form builder's data and adds surveys, quizzes and scored assessments with steps and conditional questions.

![Form editor for a quiz](docs/screenshot.jpg)

## Install

```sh
pnpm add @dsfiguer/payload-forms
```

## Configuration

```ts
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
```

The plugin adds the `forms` and `form-submissions` collections. Field names and block slugs match the official form builder, so its data keeps working. SQL projects that switch from the official plugin need a migration, because the plugin adds columns and tables.

## Options

| Option                    | Type                                                     | Default                                    | Description                                                                                                                                                                    |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `beforeEmail`             | `(emails, afterChangeParams) => emails`                  | none                                       | Called with the emails about to be sent. Return the emails to send.                                                                                                            |
| `defaultToEmail`          | `string`                                                 | the email adapter's default from address   | Recipient for an email that has none.                                                                                                                                          |
| `disabled`                | `boolean`                                                | `false`                                    | Refuses new submissions; nothing is scored, paid for or emailed. Collections, fields, admin components and the Results tab stay registered.                                    |
| `fields`                  | `Record<string, boolean \| PaymentFieldConfig>`          | every built-in block on except `payment`   | Turns field blocks on or off (`true` or `false`), overrides a built-in block (an object), or adds a custom block (an object with `slug` and `fields`). File uploads are not supported. |
| `formTypes`               | `('form' \| 'survey' \| 'quiz' \| 'assessment')[]`       | `['form', 'survey', 'quiz', 'assessment']` | Form types an editor can pick. With one entry the selector is hidden.                                                                                                          |
| `formOverrides`           | `Partial<CollectionConfig>` with `fields({ defaultFields })` | `{}` (slug `forms`)                    | Changes the forms collection. `fields` is a function that receives the default fields.                                                                                         |
| `formSubmissionOverrides` | `Partial<CollectionConfig>` with `fields({ defaultFields })` | `{}` (slug `form-submissions`)         | Changes the submissions collection. `fields` is a function that receives the default fields.                                                                                   |
| `handlePayment`           | `(beforeChangeParams) => data \| void`                   | none                                       | Called before a submission is saved. Return the data to save, or nothing.                                                                                                      |
| `redirectRelationships`   | `string[]`                                               | `[]`                                       | Collection slugs a form redirect can point to.                                                                                                                                 |

Built-in blocks: `checkbox`, `country`, `date`, `email`, `message`, `multiSelect`, `number`, `payment`, `radio`, `scale`, `select`, `state`, `step`, `text`, `textarea`.

## Compatibility

Peer range: `payload >=3.49.0 <4`.

| Payload                            | Database                | Where                                |
| ---------------------------------- | ----------------------- | ------------------------------------ |
| 3.49.0                             | SQLite                  | CI and local                         |
| 3.65.0, 3.73.0, 3.83.0, 3.90.0     | SQLite                  | CI                                   |
| 3.96.0                             | SQLite                  | CI and local, including fresh install |
| 3.96.0                             | MongoDB 8 (replica set) | CI                                   |
| 3.96.0                             | PostgreSQL 17           | CI                                   |

Payload 4 is not supported.

## Recipes

### Render a form with your own markup

The plugin ships no components and no styles. `useFormSession` from `@dsfiguer/payload-forms/react` handles steps, conditions, validation and submitting; `getFieldProps` returns the props for one field. `Form` is your project's generated `Form` type from `payload-types`. Because the renderers object `satisfies FieldRenderers`, a block type enabled in `fields` without a renderer fails the build.

```tsx
import { useFormSession } from '@dsfiguer/payload-forms/react'
import type { FieldProps, FieldRenderers, FormSessionForm } from '@dsfiguer/payload-forms/react'
import type { ReactNode } from 'react'

import type { Form } from './payload-types.js'

const Field = ({ field, children }: { children: ReactNode; field: FieldProps }) => (
  <div>
    <label {...field.labelProps}>{field.label}</label>
    {children}
    {field.error && <p {...field.errorProps}>{field.error}</p>}
  </div>
)

const renderTextInput = (field: FieldProps) => (
  <Field field={field}>
    <input {...field.inputProps} />
  </Field>
)

const renderChoices = (field: FieldProps) => (
  <fieldset {...field.groupProps}>
    <legend id={field.labelProps.id}>{field.label}</legend>
    {field.options.map((option) => (
      <label key={option.value}>
        <input {...option.inputProps} /> {option.label}
      </label>
    ))}
  </fieldset>
)

const renderers = {
  checkbox: renderTextInput,
  country: renderTextInput,
  date: renderTextInput,
  email: renderTextInput,
  message: (field) => <p>{field.label}</p>,
  multiSelect: renderChoices,
  number: renderTextInput,
  payment: renderTextInput,
  radio: renderChoices,
  scale: renderChoices,
  select: renderChoices,
  state: renderTextInput,
  text: renderTextInput,
  textarea: (field) => (
    <Field field={field}>
      <textarea {...field.inputProps} />
    </Field>
  ),
} satisfies FieldRenderers<NonNullable<Form['fields']>[number], ReactNode>

const renderersByType: Readonly<Record<string, (field: FieldProps) => ReactNode>> = renderers

export const FormRenderer = ({ form }: { form: FormSessionForm }) => {
  const { getFieldProps, submit, visibleFields } = useFormSession({ form })
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {visibleFields.map((block) => {
        const field = getFieldProps(block)
        return field && <div key={block.id}>{renderersByType[block.blockType]?.(field)}</div>
      })}
      <button type="submit">Send</button>
    </form>
  )
}
```

Each answer is stored under the field's `name`. Editors do not type names or option values: the plugin generates them from the labels, and once a form is saved they do not change when an editor edits a label. Use the name shown under each field's label in the admin, for example `{{capital_of_france}}` in emails.

Editors see only content settings. `width`, `defaultValue`, `placeholder` and `emailFrom` stay in the schema but are hidden in the admin. Set them through the API or a `fields` override.

### Turn on the payment block and allow redirects to pages

`payment` is off by default. Pass an object to turn it on; `paymentProcessor` becomes a select field in the block. `redirectRelationships` lists the collections a form can redirect to after a submission. Charge the payment in `handlePayment`.

```ts
formsPlugin({
  fields: {
    payment: {
      paymentProcessor: {
        options: [{ label: 'Stripe', value: 'stripe' }],
      },
    },
  },
  redirectRelationships: ['pages'],
}),
```

## Troubleshooting

All config errors are thrown at startup and start with `[@dsfiguer/payload-forms]`.

### `<key>: unknown option. Did you mean "<match>"?`

An option name is misspelt or does not exist. Use the suggested name, or remove the option. Without a close match the message ends with `Remove it.`

### `uploadCollections: file uploads are not supported. Remove it.`

The plugin has no upload field. Remove `uploadCollections` from the options. `fields.upload` set to `true` or an object gives `fields.upload: file uploads are not supported. Remove it.`

### `formOverrides.slug: a collection with slug "forms" already exists. Use another slug, or remove the other plugin.`

Another collection, often from `@payloadcms/plugin-form-builder`, already uses the slug. Set `formOverrides.slug` and `formSubmissionOverrides.slug` to other slugs, or remove the other plugin. On Postgres and SQLite keep the forms slug at 18 characters or fewer (15 with `payment` on); Payload throws on table or enum names over 63 characters.

### `formSubmissionOverrides.slug: is the same as the forms slug "<slug>". Use another slug.`

Both collections were given the same slug. Give `formSubmissionOverrides.slug` a different one.

### `redirectRelationships: no collection with slug "<slug>". Use one of: <slugs>.`

A slug in `redirectRelationships` does not match a collection in your config. Use one of the slugs listed in the message.

### `fields.<key>: unknown field. Use a built-in field name, or pass a block with slug and fields.`

The key is not a built-in block. Fix the name, or pass a full block with `slug` and `fields` to add a custom block.

### `formTypes: unknown type "<value>". Use "form", "survey", "quiz" or "assessment".`

`formTypes` contains a value that is not a form type. Use only the four listed values, each once.

### Submissions fail with `Forms are not accepting submissions.`

The plugin runs with `disabled: true`, so the API answers HTTP 503. Remove `disabled` or set it to `false`.
