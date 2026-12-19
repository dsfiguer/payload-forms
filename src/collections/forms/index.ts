import type { Block, CollectionConfig, CustomDocumentViewConfig, Field } from 'payload'
import { deepMergeWithSourceArrays } from 'payload'

import { componentPaths, resultsViewKey, resultsViewPath } from '../../components/componentPaths.js'
import type { PaymentFieldConfig, ResolvedFormsPluginOptions } from '../../options.js'
import { isAdminUser } from '../access.js'
import { asCollectionSlug } from '../slug.js'
import { answerKeysField } from './answerKeys.js'
import { withConditionFields } from './conditionFields.js'
import { fields } from './fields.js'
import { fillGeneratedNames, refuseProtectedSort } from './hooks.js'
import { validateOutcomeScore } from './validators.js'

const isCompleteBlock = (value: Partial<Block>): value is Block =>
  typeof value.slug === 'string' && Array.isArray(value.fields)

const resolveBlocks = (fieldsOption: ResolvedFormsPluginOptions['fields']): Block[] => {
  const blocks: Block[] = []
  for (const [key, setting] of Object.entries(fieldsOption)) {
    if (setting === false) {
      continue
    }
    const builtIn = Object.hasOwn(fields, key) ? fields[key] : undefined
    if (builtIn === undefined) {
      if (typeof setting === 'object') {
        if (isCompleteBlock(setting)) {
          blocks.push(setting)
        }
      }
      continue
    }
    if (typeof builtIn === 'function') {
      const { paymentProcessor, ...overrides }: PaymentFieldConfig =
        typeof setting === 'object' ? setting : {}
      const block = builtIn(paymentProcessor ? { paymentProcessor } : true)
      blocks.push(
        Object.keys(overrides).length > 0
          ? deepMergeWithSourceArrays<Block>(block, overrides)
          : block,
      )
      continue
    }
    blocks.push(
      typeof setting === 'object' ? deepMergeWithSourceArrays<Block>(builtIn, setting) : builtIn,
    )
  }
  return blocks.map(withConditionFields)
}

const buildRedirectField = (redirectRelationships: string[]): Field => {
  const urlField: Field = {
    name: 'url',
    type: 'text',
    label: 'URL to redirect to',
    required: true,
  }

  if (redirectRelationships.length === 0) {
    return {
      name: 'redirect',
      type: 'group',
      admin: {
        condition: (_, siblingData: { confirmationType?: string }) =>
          siblingData?.confirmationType === 'redirect',
        hideGutter: true,
      },
      fields: [urlField],
      label: 'Redirect',
    }
  }

  return {
    name: 'redirect',
    type: 'group',
    admin: {
      condition: (_, siblingData: { confirmationType?: string }) =>
        siblingData?.confirmationType === 'redirect',
      hideGutter: true,
    },
    fields: [
      {
        name: 'type',
        type: 'radio',
        admin: { layout: 'horizontal' },
        defaultValue: 'reference',
        options: [
          { label: 'Internal link', value: 'reference' },
          { label: 'Custom URL', value: 'custom' },
        ],
      },
      {
        name: 'reference',
        type: 'relationship',
        admin: {
          condition: (_, siblingData: { type?: string }) => siblingData?.type === 'reference',
        },
        label: 'Document to link to',
        maxDepth: 2,
        relationTo: redirectRelationships.map(asCollectionSlug),
        required: true,
      },
      {
        ...urlField,
        admin: {
          condition: (_, siblingData: { type?: string }) => siblingData?.type === 'custom',
        },
        label: 'Custom URL',
      },
    ],
    label: 'Redirect',
  }
}

const emailsField: Field = {
  name: 'emails',
  type: 'array',
  access: {
    read: isAdminUser,
  },
  admin: {
    description:
      "Send custom emails when the form submits. Use comma separated lists to send the same email to multiple recipients. To reference a value from this form, wrap that field's name with double curly brackets, i.e. {{firstName}}. You can use a wildcard {{*}} to output all data and {{*:table}} to format it as an HTML table in the email. On a quiz or assessment, {{result.score}}, {{result.maxScore}}, {{result.percentage}}, {{result.passed}} and {{result.outcome}} give the result.",
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'emailTo',
          type: 'text',
          admin: {
            placeholder: '"Email Sender" <sender@email.com>',
            width: '100%',
          },
          label: 'Email To',
        },
        {
          name: 'cc',
          type: 'text',
          admin: { style: { maxWidth: '50%' } },
          label: 'CC',
        },
        {
          name: 'bcc',
          type: 'text',
          admin: { style: { maxWidth: '50%' } },
          label: 'BCC',
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'replyTo',
          type: 'text',
          admin: {
            placeholder: '"Reply To" <reply-to@email.com>',
            width: '100%',
          },
          label: 'Reply To',
        },
        {
          name: 'emailFrom',
          type: 'text',
          admin: {
            hidden: true,
            placeholder: '"Email From" <email-from@email.com>',
          },
          label: 'Email From',
        },
      ],
    },
    {
      name: 'subject',
      type: 'text',
      defaultValue: "You've received a new message.",
      label: 'Subject',
      localized: true,
      required: true,
    },
    {
      name: 'message',
      type: 'richText',
      admin: {
        description: 'Enter the message that should be sent in this email.',
      },
      label: 'Message',
      localized: true,
    },
  ],
}

const outcomesField: Field = {
  name: 'outcomes',
  type: 'array',
  access: {
    read: isAdminUser,
  },
  admin: {
    condition: (data: { formType?: string }) => data?.formType === 'assessment',
    description:
      'The respondent gets the outcome with the highest "From score" at or below their score.',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Title',
      localized: true,
      required: true,
    },
    {
      name: 'fromScore',
      type: 'number',
      label: 'From score',
      required: true,
      validate: validateOutcomeScore,
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Description',
      localized: true,
    },
  ],
  label: 'Outcomes',
  labels: { plural: 'Outcomes', singular: 'Outcome' },
}

type AdminComponents = NonNullable<NonNullable<CollectionConfig['admin']>['components']>

/**
 * Adds the Results tab beside the views the project already set. A project that replaced the
 * whole edit view with `root` keeps it as it is.
 */
const withResultsView = (
  components: AdminComponents | undefined,
  submissionsSlug: string,
): AdminComponents => {
  const edit = components?.views?.edit
  if (edit?.root) {
    return components ?? {}
  }
  const { root: _root, ...otherViews } = edit ?? {}
  const resultsView: CustomDocumentViewConfig = {
    Component: {
      path: componentPaths.formResultsView,
      serverProps: { submissionsSlug },
    },
    path: resultsViewPath,
    tab: { href: resultsViewPath, label: 'Results' },
  }
  return {
    ...components,
    views: {
      ...components?.views,
      edit: { [resultsViewKey]: resultsView, ...otherViews },
    },
  }
}

export const generateFormCollection = (options: ResolvedFormsPluginOptions): CollectionConfig => {
  const { formOverrides, formTypes } = options
  const defaultFormType = formTypes.includes('form') ? 'form' : (formTypes[0] ?? 'form')
  const typeLabels = {
    assessment: 'Assessment (points per answer, outcome by score)',
    form: 'Form',
    quiz: 'Quiz (right or wrong answers, pass mark)',
    survey: 'Survey',
  } as const

  const defaultFields: Field[] = [
    {
      name: 'title',
      type: 'text',
      label: 'Title',
      required: true,
    },
    {
      name: 'formType',
      type: 'select',
      admin: {
        hidden: formTypes.length === 1,
      },
      defaultValue: defaultFormType,
      label: 'Type',
      options: formTypes.map((formType) => ({ label: typeLabels[formType], value: formType })),
      required: true,
    },
    {
      name: 'fields',
      type: 'blocks',
      blocks: resolveBlocks(options.fields),
      label: 'Fields',
      labels: { plural: 'Fields', singular: 'Field' },
    },
    answerKeysField,
    {
      name: 'answerKeysSync',
      type: 'ui',
      admin: { components: { Field: componentPaths.answerKeysSync } },
    },
    {
      name: 'passMark',
      type: 'number',
      admin: {
        condition: (data: { formType?: string }) => data?.formType === 'quiz',
        description: 'Percent of the points needed to pass.',
        step: 1,
      },
      label: 'Pass mark (percent)',
      max: 100,
      min: 0,
    },
    {
      name: 'respondentResult',
      type: 'select',
      admin: {
        condition: (data: { formType?: string }) =>
          data?.formType === 'quiz' || data?.formType === 'assessment',
        description:
          'What the respondent sees after submitting. Showing the answers works for quizzes only; an assessment shows the score.',
      },
      defaultValue: 'score',
      label: 'Show the respondent',
      options: [
        { label: 'Nothing', value: 'none' },
        { label: 'Score and outcome', value: 'score' },
        { label: 'Score, outcome and correct answers', value: 'answers' },
      ],
    },
    outcomesField,
    {
      name: 'submitButtonLabel',
      type: 'text',
      label: 'Submit Button Label',
      localized: true,
    },
    {
      name: 'confirmationType',
      type: 'radio',
      admin: {
        description:
          'Choose whether to display an on-page message or redirect to a different page after they submit the form.',
        layout: 'horizontal',
      },
      defaultValue: 'message',
      label: 'Confirmation Type',
      options: [
        { label: 'Message', value: 'message' },
        { label: 'Redirect', value: 'redirect' },
      ],
    },
    {
      name: 'confirmationMessage',
      type: 'richText',
      admin: {
        condition: (_, siblingData: { confirmationType?: string }) =>
          siblingData?.confirmationType === 'message',
      },
      label: 'Confirmation Message',
      localized: true,
      required: true,
    },
    buildRedirectField(options.redirectRelationships),
    emailsField,
  ]

  const hooks = formOverrides.hooks ?? {}

  return {
    ...formOverrides,
    slug: options.formSlug,
    access: {
      create: isAdminUser,
      delete: isAdminUser,
      read: () => true,
      readVersions: isAdminUser,
      update: isAdminUser,
      ...formOverrides.access,
    },
    admin: {
      defaultColumns: ['title', 'formType', 'updatedAt'],
      enableRichTextRelationship: false,
      useAsTitle: 'title',
      ...formOverrides.admin,
      components: withResultsView(formOverrides.admin?.components, options.formSubmissionSlug),
    },
    fields: formOverrides.fields ? formOverrides.fields({ defaultFields }) : defaultFields,
    hooks: {
      ...hooks,
      beforeOperation: [refuseProtectedSort, ...(hooks.beforeOperation ?? [])],
      beforeValidate: [fillGeneratedNames, ...(hooks.beforeValidate ?? [])],
    },
  }
}
