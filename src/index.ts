import type { Config } from 'payload'

import { assertSlugsAvailable, resolveOptions, type FormsPluginOptions } from './options.js'

export { getPaymentTotal } from './engine/getPaymentTotal.js'
export type {
  BeforeEmail,
  FieldsOption,
  FieldsOverride,
  FormsCollectionOverrides,
  FormsPluginOptions,
  HandlePayment,
  ResolvedFormsPluginOptions,
} from './options.js'
export type * from './types.js'

export const formsPlugin =
  (input?: FormsPluginOptions) =>
  (config: Config): Config => {
    const options = resolveOptions(input)
    const existingCollections = config.collections ?? []
    assertSlugsAvailable(
      options,
      existingCollections.map(({ slug }) => slug),
    )

    return { ...config, collections: [...existingCollections] }
  }
