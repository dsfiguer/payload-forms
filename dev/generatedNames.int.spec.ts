import { describe, expect, it } from 'vitest'

import {
  fieldNameFallback,
  optionValueFallback,
  toGeneratedName,
  uniqueName,
} from '../src/engine/generatedNames.js'

describe('generated names', () => {
  it('generated names: accents dropped, symbols to _, empty becomes field/option, at most 50 characters with the suffix', () => {
    expect(toGeneratedName('Crème Brûlée, Señor!', fieldNameFallback)).toBe('creme_brulee_senor')
    expect(toGeneratedName('  Your E-mail (work) ', fieldNameFallback)).toBe('your_e_mail_work')
    expect(toGeneratedName('???', fieldNameFallback)).toBe('field')
    expect(toGeneratedName('', optionValueFallback)).toBe('option')

    const long = toGeneratedName('a'.repeat(80), fieldNameFallback)
    expect(long).toHaveLength(50)

    const suffixed = uniqueName(long, [long])
    expect(suffixed).toBe(`${'a'.repeat(48)}_2`)
    expect(suffixed).toHaveLength(50)
    expect(uniqueName('color', ['color', 'color_2'])).toBe('color_3')
  })
})
