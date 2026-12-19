// --- sample start ---
import { useFormSession } from '@dsfiguer/payload-forms/react'
import type { FieldProps, FieldRenderers, FormSessionForm } from '@dsfiguer/payload-forms/react'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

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
// --- sample end ---

const form = {
  id: 1,
  fields: [
    { blockType: 'text', id: 'n', label: 'Your name', name: 'name', required: true },
    { blockType: 'email', id: 'e', label: 'Your email', name: 'email' },
    {
      blockType: 'radio',
      id: 'c',
      label: 'Colour',
      name: 'colour',
      options: [
        { label: 'Red', value: 'red' },
        { label: 'Blue', value: 'blue' },
      ],
    },
  ],
}

describe('renderForm sample', () => {
  it('the README sample renders labels, input types, radio options and aria ids', () => {
    const html = renderToStaticMarkup(<FormRenderer form={form} />)

    expect(html).toContain('>Your name</label>')
    expect(html).toContain('>Your email</label>')
    expect(html).toMatch(
      /<input[^>]*type="text"[^>]*name="name"|<input[^>]*name="name"[^>]*type="text"/,
    )
    expect(html).toMatch(/<input[^>]*type="email"/)
    expect(html).toMatch(/<input[^>]*type="radio"[^>]*value="red"/)
    expect(html).toMatch(/<input[^>]*type="radio"[^>]*value="blue"/)
    expect(html).toContain('>Colour</legend>')
    expect(html).toContain('role="radiogroup"')
    const labelFor = /<label for="([^"]+)" id="[^"]+">Your name<\/label>/.exec(html)?.[1]
    expect(labelFor).toBeTruthy()
    expect(html).toContain(`id="${labelFor}"`)
    expect(html).toMatch(/aria-labelledby="([^"]+)"/)
    expect(html).toContain('<button type="submit">Send</button>')
  })
})
