import type { CollectionSlug, TypedLocale } from 'payload'

// A project's generated types narrow these two types to its own slugs and locales. The package's
// own types do not, so the assertion is needed in one program and redundant in the other.

// oxlint-disable-next-line typescript/no-unnecessary-type-assertion
export const asCollectionSlug = (slug: string): CollectionSlug => slug as CollectionSlug

// oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion
export const asLocale = (locale: string): TypedLocale => locale as unknown as TypedLocale
