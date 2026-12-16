import type { Config } from 'payload'

import { generateFormCollection } from './collections/forms/index.js'
import { generateSubmissionCollection } from './collections/submissions/index.js'
import { allComponentPaths } from './components/componentPaths.js'
import {
  assertRedirectRelationships,
  assertSlugsAvailable,
  resolveOptions,
  type FormsPluginOptions,
} from './options.js'

export { fields } from './collections/forms/fields.js'
export type { FieldBlocks } from './collections/forms/fields.js'
export { getPaymentTotal } from './engine/getPaymentTotal.js'
export type {
  BeforeEmail,
  FieldsOption,
  FieldsOverride,
  FormsCollectionOverrides,
  FormsPluginOptions,
  HandlePayment,
  PaymentFieldConfig,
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

    const payloadDefaultUsers =
      config.admin?.user || existingCollections.some(({ auth }) => auth) ? [] : ['users']
    assertRedirectRelationships(options, [
      ...existingCollections.map(({ slug }) => slug),
      options.formSlug,
      options.formSubmissionSlug,
      ...payloadDefaultUsers,
    ])

    const dependencies: NonNullable<NonNullable<Config['admin']>['dependencies']> = {
      ...config.admin?.dependencies,
    }
    for (const path of allComponentPaths) {
      dependencies[path] = { type: 'component', path }
    }

    return {
      ...config,
      admin: { ...config.admin, dependencies },
      collections: [
        ...existingCollections,
        generateFormCollection(options),
        generateSubmissionCollection(options),
      ],
    }
  }
