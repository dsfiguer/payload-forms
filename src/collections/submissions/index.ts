import type { CollectionConfig, Field } from 'payload'

import { sendSubmissionEmails } from '../../email/sendEmail.js'
import type { ResolvedFormsPluginOptions } from '../../options.js'
import { isAdminUser } from '../access.js'
import { asCollectionSlug } from '../slug.js'
import { defaultPaymentFields, resultField } from './fields.js'
import {
  refuseWhenDisabled,
  scoreAndCharge,
  shapeCreateResponse,
  validateSubmission,
} from './hooks.js'

export const generateSubmissionCollection = (
  options: ResolvedFormsPluginOptions,
): CollectionConfig => {
  const { formSubmissionOverrides } = options
  const hooks = formSubmissionOverrides.hooks ?? {}

  const defaultFields: Field[] = [
    {
      name: 'form',
      type: 'relationship',
      relationTo: asCollectionSlug(options.formSlug),
      required: true,
    },
    {
      name: 'submissionData',
      type: 'array',
      fields: [
        {
          name: 'field',
          type: 'text',
          required: true,
        },
        {
          name: 'value',
          type: 'textarea',
          required: true,
          validate: (value: unknown) =>
            typeof value === 'undefined' ? 'This field is required.' : true,
        },
      ],
    },
    resultField,
  ]
  if (options.fields.payment) {
    defaultFields.push(defaultPaymentFields)
  }

  return {
    disableDuplicate: true,
    ...formSubmissionOverrides,
    slug: options.formSubmissionSlug,
    access: {
      create: () => true,
      delete: isAdminUser,
      read: isAdminUser,
      update: () => false,
      ...formSubmissionOverrides.access,
    },
    admin: {
      defaultColumns: ['form', 'createdAt', 'result.percentage'],
      ...formSubmissionOverrides.admin,
      enableRichTextRelationship: false,
    },
    fields: formSubmissionOverrides.fields
      ? formSubmissionOverrides.fields({ defaultFields })
      : defaultFields,
    hooks: {
      ...hooks,
      afterChange: [
        (params) => sendSubmissionEmails(params, options),
        ...(hooks.afterChange ?? []),
      ],
      afterOperation: [shapeCreateResponse(options), ...(hooks.afterOperation ?? [])],
      beforeChange: [scoreAndCharge(options), ...(hooks.beforeChange ?? [])],
      beforeOperation: [refuseWhenDisabled(options), ...(hooks.beforeOperation ?? [])],
      beforeValidate: [validateSubmission(options), ...(hooks.beforeValidate ?? [])],
    },
  }
}
