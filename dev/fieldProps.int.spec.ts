import { describe, expect, it, vi } from 'vitest'

import { buildFieldProps } from '../src/react/fieldProps.js'
import type { AnswerValue, FormBlock } from '../src/types.js'

const build = (
  block: FormBlock,
  extra: { error?: string; value?: string | string[] | boolean } = {},
  setValue: (name: string, value: AnswerValue) => void = () => undefined,
) =>
  buildFieldProps({
    block,
    error: extra.error,
    idPrefix: 'f',
    setValue,
    value: extra.value,
  })

const options = [
  { label: 'Red', value: 'red' },
  { label: 'Blue', value: 'blue' },
]

describe('getFieldProps', () => {
  it('getFieldProps returns the right kind, input type, options and aria ids for each built-in block', () => {
    const kinds: [FormBlock, string, string | undefined][] = [
      [{ blockType: 'text', id: 'a', label: 'A', name: 'a' }, 'text', 'text'],
      [{ blockType: 'email', id: 'a', label: 'A', name: 'a' }, 'text', 'email'],
      [{ blockType: 'number', id: 'a', label: 'A', name: 'a' }, 'text', 'number'],
      [{ blockType: 'date', id: 'a', label: 'A', name: 'a' }, 'text', 'date'],
      [{ blockType: 'textarea', id: 'a', label: 'A', name: 'a' }, 'textarea', undefined],
      [{ blockType: 'checkbox', id: 'a', label: 'A', name: 'a' }, 'checkbox', 'checkbox'],
      [{ blockType: 'select', id: 'a', label: 'A', name: 'a', options }, 'choice', undefined],
      [{ blockType: 'radio', id: 'a', label: 'A', name: 'a', options }, 'choice', undefined],
      [{ blockType: 'multiSelect', id: 'a', label: 'A', name: 'a', options }, 'choices', undefined],
    ]
    for (const [block, kind, type] of kinds) {
      const props = build(block)
      expect(props?.kind).toBe(kind)
      expect(props?.inputProps.type).toBe(type)
    }

    const radio = build(
      { blockType: 'radio', id: 'q', label: 'Colour', name: 'colour', options, required: true },
      { error: 'Pick one', value: 'blue' },
    )
    expect(radio?.options.map((option) => [option.value, option.label, option.selected])).toEqual([
      ['red', 'Red', false],
      ['blue', 'Blue', true],
    ])
    expect(radio?.options[0]?.inputProps.type).toBe('radio')
    expect(radio?.groupProps).toMatchObject({
      'aria-describedby': 'f-q-error',
      'aria-invalid': true,
      'aria-labelledby': 'f-q-label',
      role: 'radiogroup',
    })
    expect(radio?.labelProps).toEqual({ htmlFor: 'f-q', id: 'f-q-label' })
    expect(radio?.errorProps).toEqual({ id: 'f-q-error' })

    const text = build(
      { blockType: 'text', description: 'Hint', id: 'n', label: 'Name', name: 'name' },
      { error: 'Bad' },
    )
    expect(text?.inputProps['aria-describedby']).toBe('f-n-hint f-n-error')
    expect(text?.inputProps['aria-invalid']).toBe(true)

    const scale = build({ blockType: 'scale', id: 's', label: 'S', max: 3, min: 1, name: 's' })
    expect(scale?.kind).toBe('choice')
    expect(scale?.options.map((option) => option.value)).toEqual(['1', '2', '3'])

    expect(build({ blockType: 'message', label: 'Note' })?.kind).toBe('message')
  })

  it('choices toggles an option in and out', () => {
    const setValue = vi.fn<(name: string, value: AnswerValue) => void>()
    const block: FormBlock = {
      blockType: 'multiSelect',
      id: 'm',
      label: 'M',
      name: 'm',
      options,
    }
    const props = build(block, { value: ['red'] }, setValue)
    props?.options[1]?.inputProps.onChange({ target: { checked: true } })
    expect(setValue).toHaveBeenLastCalledWith('m', ['red', 'blue'])
    props?.options[0]?.inputProps.onChange({ target: { checked: false } })
    expect(setValue).toHaveBeenLastCalledWith('m', [])
  })
})
