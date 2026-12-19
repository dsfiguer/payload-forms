import { describe, expect, it } from 'vitest'

import type { FieldRenderers } from '../src/react/fieldProps.js'

type Blocks =
  | { blockType: 'radio'; label?: string }
  | { blockType: 'step'; title?: string }
  | { blockType: 'text'; label?: string }

describe('FieldRenderers', () => {
  it('a renderer object missing an enabled block type fails typecheck', () => {
    // @ts-expect-error the `text` renderer is missing
    const missing: FieldRenderers<Blocks, string> = {
      radio: () => 'radio',
    }
    const complete: FieldRenderers<Blocks, string> = {
      radio: () => 'radio',
      text: () => 'text',
    }
    expect(Object.keys(missing)).toEqual(['radio'])
    expect(Object.keys(complete)).toEqual(['radio', 'text'])
  })
})
