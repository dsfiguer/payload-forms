import type {
  ArrayField,
  Block,
  CheckboxField,
  Field,
  NumberField,
  SelectField,
  TextField,
  UIField,
} from 'payload'

import { componentPaths } from '../../components/componentPaths.js'
import type { PaymentFieldConfig } from '../../options.js'
import {
  validateFieldName,
  validateOptionValue,
  validateScaleMaximum,
  validateScaleMinimum,
} from './validators.js'

const name: TextField = {
  name: 'name',
  type: 'text',
  label: 'Name (lowercase, no special characters)',
  required: true,
  validate: validateFieldName,
}

const label: TextField = {
  name: 'label',
  type: 'text',
  label: 'Label',
  localized: true,
}

const required: CheckboxField = {
  name: 'required',
  type: 'checkbox',
  label: 'Required',
}

const width: NumberField = {
  name: 'width',
  type: 'number',
  label: 'Field Width (percentage)',
}

const placeholder: TextField = {
  name: 'placeholder',
  type: 'text',
  label: 'Placeholder',
}

const nameAndLabelRow: Field = {
  type: 'row',
  fields: [
    { ...name, admin: { width: '50%' } },
    { ...label, admin: { width: '50%' } },
  ],
}

const widthAndDefaultTextRow: Field = {
  type: 'row',
  fields: [
    { ...width, admin: { width: '50%' } },
    {
      name: 'defaultValue',
      type: 'text',
      admin: { width: '50%' },
      label: 'Default Value',
      localized: true,
    },
  ],
}

const optionAnswerKey: UIField = {
  name: 'answerKey',
  type: 'ui',
  admin: { components: { Field: componentPaths.optionAnswerKey } },
}

const questionPoints: UIField = {
  name: 'questionPoints',
  type: 'ui',
  admin: { components: { Field: componentPaths.questionPoints } },
}

const optionsField = (optionsLabel: string): ArrayField => ({
  name: 'options',
  type: 'array',
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'label',
          type: 'text',
          admin: { width: '50%' },
          label: 'Label',
          localized: true,
          required: true,
        },
        {
          name: 'value',
          type: 'text',
          admin: { width: '50%' },
          label: 'Value',
          required: true,
          validate: validateOptionValue,
        },
      ],
    },
    optionAnswerKey,
  ],
  label: optionsLabel,
  labels: { plural: 'Options', singular: 'Option' },
})

const Radio: Block = {
  slug: 'radio',
  fields: [
    nameAndLabelRow,
    widthAndDefaultTextRow,
    optionsField('Radio Attribute Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Radio Fields', singular: 'Radio' },
}

const Select: Block = {
  slug: 'select',
  fields: [
    nameAndLabelRow,
    widthAndDefaultTextRow,
    { type: 'row', fields: [{ ...placeholder }] },
    optionsField('Select Attribute Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Select Fields', singular: 'Select' },
}

const MultiSelect: Block = {
  slug: 'multiSelect',
  fields: [
    nameAndLabelRow,
    {
      type: 'row',
      fields: [
        { ...width, admin: { width: '50%' } },
        { ...placeholder, admin: { width: '50%' } },
      ],
    },
    optionsField('Multi Select Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Multi Select Fields', singular: 'Multi Select' },
}

const Scale: Block = {
  slug: 'scale',
  fields: [
    nameAndLabelRow,
    {
      type: 'row',
      fields: [
        {
          name: 'min',
          type: 'number',
          admin: { step: 1, width: '50%' },
          defaultValue: 1,
          label: 'Minimum',
          validate: validateScaleMinimum,
        },
        {
          name: 'max',
          type: 'number',
          admin: { step: 1, width: '50%' },
          defaultValue: 5,
          label: 'Maximum',
          validate: validateScaleMaximum,
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'minLabel',
          type: 'text',
          admin: { width: '50%' },
          label: 'Label for the minimum',
          localized: true,
        },
        {
          name: 'maxLabel',
          type: 'text',
          admin: { width: '50%' },
          label: 'Label for the maximum',
          localized: true,
        },
      ],
    },
    { type: 'row', fields: [{ ...width, admin: { width: '50%' } }] },
    required,
  ],
  labels: { plural: 'Scale Fields', singular: 'Scale' },
}

const Step: Block = {
  slug: 'step',
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Title',
      localized: true,
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Description',
      localized: true,
    },
  ],
  labels: { plural: 'Steps', singular: 'Step' },
}

const Text: Block = {
  slug: 'text',
  fields: [nameAndLabelRow, widthAndDefaultTextRow, required],
  labels: { plural: 'Text Fields', singular: 'Text' },
}

const TextArea: Block = {
  slug: 'textarea',
  fields: [nameAndLabelRow, widthAndDefaultTextRow, required],
  labels: { plural: 'Text Area Fields', singular: 'Text Area' },
}

const NumberBlock: Block = {
  slug: 'number',
  fields: [
    nameAndLabelRow,
    {
      type: 'row',
      fields: [
        { ...width, admin: { width: '50%' } },
        {
          name: 'defaultValue',
          type: 'number',
          admin: { width: '50%' },
          label: 'Default Value',
        },
      ],
    },
    required,
  ],
  labels: { plural: 'Number Fields', singular: 'Number' },
}

const Email: Block = {
  slug: 'email',
  fields: [nameAndLabelRow, width, required],
  labels: { plural: 'Email Fields', singular: 'Email' },
}

const State: Block = {
  slug: 'state',
  fields: [nameAndLabelRow, width, required],
  labels: { plural: 'State Fields', singular: 'State' },
}

const Country: Block = {
  slug: 'country',
  fields: [nameAndLabelRow, width, required],
  labels: { plural: 'Country Fields', singular: 'Country' },
}

const Checkbox: Block = {
  slug: 'checkbox',
  fields: [
    nameAndLabelRow,
    {
      type: 'row',
      fields: [
        { ...width, admin: { width: '50%' } },
        { ...required, admin: { width: '50%' } },
      ],
    },
    {
      name: 'defaultValue',
      type: 'checkbox',
      label: 'Checked by default',
    },
  ],
  labels: { plural: 'Checkbox Fields', singular: 'Checkbox' },
}

const DateBlock: Block = {
  slug: 'date',
  fields: [
    nameAndLabelRow,
    {
      type: 'row',
      fields: [
        { ...width, admin: { width: '50%' } },
        { ...required, admin: { width: '50%' } },
      ],
    },
    {
      name: 'defaultValue',
      type: 'date',
      label: 'Default Value',
    },
  ],
  labels: { plural: 'Date Fields', singular: 'Date' },
}

const Message: Block = {
  slug: 'message',
  fields: [
    {
      name: 'message',
      type: 'richText',
      localized: true,
    },
  ],
  labels: { plural: 'Message Blocks', singular: 'Message' },
}

const Payment = (config?: PaymentFieldConfig | boolean): Block => {
  const processorOverrides =
    typeof config === 'object' && config !== null ? config.paymentProcessor : undefined
  const paymentProcessorField: SelectField | null = processorOverrides
    ? {
        label: 'Payment Processor',
        options: [],
        ...processorOverrides,
        name: 'paymentProcessor',
        type: 'select',
      }
    : null

  return {
    slug: 'payment',
    fields: [
      nameAndLabelRow,
      {
        type: 'row',
        fields: [
          { ...width, admin: { width: '50%' } },
          {
            name: 'basePrice',
            type: 'number',
            admin: { width: '50%' },
            label: 'Base Price',
          },
        ],
      },
      ...(paymentProcessorField ? [paymentProcessorField] : []),
      {
        name: 'priceConditions',
        type: 'array',
        fields: [
          {
            name: 'fieldToUse',
            type: 'text',
            admin: { components: { Field: componentPaths.paymentFieldToUse } },
            label: 'Field to use',
          },
          {
            name: 'condition',
            type: 'select',
            defaultValue: 'hasValue',
            label: 'Condition',
            options: [
              { label: 'Has Any Value', value: 'hasValue' },
              { label: 'Equals', value: 'equals' },
              { label: 'Does Not Equal', value: 'notEquals' },
            ],
          },
          {
            name: 'valueForCondition',
            type: 'text',
            admin: {
              condition: (_, siblingData: { condition?: string }) =>
                siblingData?.condition === 'equals' || siblingData?.condition === 'notEquals',
            },
            label: 'Value',
          },
          {
            name: 'operator',
            type: 'select',
            defaultValue: 'add',
            options: [
              { label: 'Add', value: 'add' },
              { label: 'Subtract', value: 'subtract' },
              { label: 'Multiply', value: 'multiply' },
              { label: 'Divide', value: 'divide' },
            ],
          },
          {
            name: 'valueType',
            type: 'radio',
            admin: { width: '100%' },
            defaultValue: 'static',
            label: 'Value Type',
            options: [
              { label: 'Static Value', value: 'static' },
              { label: 'Value Of Field', value: 'valueOfField' },
            ],
          },
          {
            name: 'valueForOperator',
            type: 'text',
            admin: { components: { Field: componentPaths.paymentValueForOperator } },
            label: 'Value',
          },
        ],
        label: 'Price Conditions',
        labels: { plural: 'Price Conditions', singular: 'Price Condition' },
      },
      required,
    ],
    labels: { plural: 'Payment Fields', singular: 'Payment' },
  }
}

export type FieldBlocks = Record<string, ((config?: PaymentFieldConfig | boolean) => Block) | Block>

export const fields: FieldBlocks = {
  checkbox: Checkbox,
  country: Country,
  date: DateBlock,
  email: Email,
  message: Message,
  multiSelect: MultiSelect,
  number: NumberBlock,
  payment: Payment,
  radio: Radio,
  scale: Scale,
  select: Select,
  state: State,
  step: Step,
  text: Text,
  textarea: TextArea,
}
