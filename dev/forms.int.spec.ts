import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from './payload.config.js'
import type { Form } from './payload-types.js'

let payload: Payload

const richText = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          {
            type: 'text',
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            text: 'Thanks',
            version: 1,
          },
        ],
        direction: 'ltr' as const,
        format: '' as const,
        indent: 0,
        version: 1,
      },
    ],
    direction: 'ltr' as const,
    format: '' as const,
    indent: 0,
    version: 1,
  },
}

const baseForm = {
  confirmationMessage: richText,
  confirmationType: 'message' as const,
  formType: 'form' as const,
}

type Row = Record<string, unknown> & { id?: string }

const isRecord = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const rowsFrom = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRecord) : [])

const isFormFields = (value: unknown): value is NonNullable<Form['fields']> =>
  Array.isArray(value) && value.every(isRecord)

const toFormFields = (rows: Row[]): NonNullable<Form['fields']> => {
  if (!isFormFields(rows)) {
    throw new Error('Expected form field rows')
  }
  return rows
}

const create = (title: string, fields: Row[], extra: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'forms',
    data: { ...baseForm, ...extra, fields: toFormFields(fields), title },
  })

const rowsOf = (form: { fields?: unknown }): Row[] => rowsFrom(form.fields)

const optionsOf = (row: Row | undefined): Row[] => rowsFrom(row?.options)

beforeAll(async () => {
  payload = await getPayload({ config })
})

afterAll(async () => {
  await payload.destroy()
})

describe('generated names on the server', () => {
  it('a form created without names or option values gets them from the labels, unique per form and per field', async () => {
    const form = await create('Names', [
      { blockType: 'text', label: 'Your Name' },
      { blockType: 'text', label: 'Your name' },
      {
        blockType: 'radio',
        label: 'Colour',
        options: [{ label: 'Light Blue' }, { label: 'Light blue' }, { label: 'Red' }],
      },
      {
        blockType: 'select',
        label: 'Size',
        options: [{ label: 'Red' }],
      },
    ])
    const rows = rowsOf(form)
    expect(rows.map((row) => row.name)).toEqual(['your_name', 'your_name_2', 'colour', 'size'])
    const radio = optionsOf(rows[2])
    expect(radio.map((option) => option.value)).toEqual(['light_blue', 'light_blue_2', 'red'])
    const select = optionsOf(rows[3])
    expect(select.map((option) => option.value)).toEqual(['red'])
  })

  it('a saved field or option keeps its name on update, even when sent without one or with a new label', async () => {
    const form = await create('Keep', [
      { blockType: 'text', label: 'First' },
      { blockType: 'radio', label: 'Pick', options: [{ label: 'One' }, { label: 'Two' }] },
    ])
    const [text, radio] = rowsOf(form)
    const [one, two] = optionsOf(radio)
    expect(text?.name).toBe('first')
    expect(radio?.name).toBe('pick')

    const updated = await payload.update({
      collection: 'forms',
      id: form.id,
      data: {
        fields: toFormFields([
          { blockType: 'text', id: text?.id, label: 'Renamed', name: '' },
          {
            blockType: 'radio',
            id: radio?.id,
            label: 'Changed',
            name: '',
            options: [
              { id: one?.id, label: 'Uno', value: '' },
              { id: two?.id, label: 'Dos' },
            ],
          },
        ]),
      },
    })
    const [newText, newRadio] = rowsOf(updated)
    expect(newText?.name).toBe('first')
    expect(newText?.label).toBe('Renamed')
    expect(newRadio?.name).toBe('pick')
    expect(optionsOf(newRadio).map((option) => option.value)).toEqual(['one', 'two'])
  })

  it('a block with neither label nor name is rejected with "Enter a label."', async () => {
    const failure: unknown = await create('No label', [{ blockType: 'text' }]).then(
      () => undefined,
      (error: unknown) => error,
    )
    const data = isRecord(failure) ? failure.data : undefined
    const errors = isRecord(data) ? rowsFrom(data.errors) : []
    expect(errors.map((entry) => entry.message)).toContain('Enter a label.')
  })
})

describe('hidden settings', () => {
  it('width, default value, placeholder and emailFrom still save and read back through the API', async () => {
    const fields: Row[] = [
      { blockType: 'text', defaultValue: 'hello', label: 'A', width: 50 },
      { blockType: 'select', label: 'B', options: [{ label: 'X' }], placeholder: 'Pick' },
      { blockType: 'number', defaultValue: 7, label: 'C' },
      { blockType: 'checkbox', defaultValue: true, label: 'D' },
    ]
    const form = await create('Hidden', fields, {
      emails: [
        {
          emailFrom: 'from@example.test',
          emailTo: 'to@example.test',
          message: richText,
          subject: 'Hi',
        },
      ],
    })
    const read = await payload.findByID({ collection: 'forms', id: form.id })
    const rows = rowsOf(read)
    expect(rows[0]).toMatchObject({ defaultValue: 'hello', width: 50 })
    expect(rows[1]).toMatchObject({ placeholder: 'Pick' })
    expect(rows[2]).toMatchObject({ defaultValue: 7 })
    expect(rows[3]).toMatchObject({ defaultValue: true })
    expect(read.emails?.[0]?.emailFrom).toBe('from@example.test')
  })
})
