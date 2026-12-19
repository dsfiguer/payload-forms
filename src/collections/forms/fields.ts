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
  validateBlockLabel,
  validateFieldName,
  validateOptionValue,
  validateScaleMaximum,
  validateScaleMinimum,
} from './validators.js'

const name: TextField = {
  name: 'name',
  type: 'text',
  admin: { components: { Field: componentPaths.generatedName } },
  label: 'Name',
  required: true,
  validate: validateFieldName,
}

const label: TextField = {
  name: 'label',
  type: 'text',
  label: 'Label',
  localized: true,
  validate: validateBlockLabel,
}

const labelAndName: Field[] = [label, name]

const required: CheckboxField = {
  name: 'required',
  type: 'checkbox',
  label: 'Required',
}

const width: NumberField = {
  name: 'width',
  type: 'number',
  admin: { hidden: true },
  label: 'Field Width (percentage)',
}

const placeholder: TextField = {
  name: 'placeholder',
  type: 'text',
  admin: { hidden: true },
  label: 'Placeholder',
}

const defaultText: TextField = {
  name: 'defaultValue',
  type: 'text',
  admin: { hidden: true },
  label: 'Default Value',
  localized: true,
}

const disableBlockName = { disableBlockName: true } as const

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
      name: 'label',
      type: 'text',
      label: 'Label',
      localized: true,
      required: true,
    },
    {
      name: 'value',
      type: 'text',
      admin: { components: { Field: componentPaths.generatedOptionValue } },
      label: 'Value',
      required: true,
      validate: validateOptionValue,
    },
    optionAnswerKey,
  ],
  label: optionsLabel,
  labels: { plural: 'Options', singular: 'Option' },
})

const Radio: Block = {
  slug: 'radio',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    defaultText,
    optionsField('Radio Attribute Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Radio Fields', singular: 'Radio' },
}

const Select: Block = {
  slug: 'select',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    defaultText,
    placeholder,
    optionsField('Select Attribute Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Select Fields', singular: 'Select' },
}

const MultiSelect: Block = {
  slug: 'multiSelect',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    placeholder,
    optionsField('Multi Select Options'),
    questionPoints,
    required,
  ],
  labels: { plural: 'Multi Select Fields', singular: 'Multi Select' },
}

const Scale: Block = {
  slug: 'scale',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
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
    width,
    required,
  ],
  labels: { plural: 'Scale Fields', singular: 'Scale' },
}

const Step: Block = {
  slug: 'step',
  admin: disableBlockName,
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
  admin: disableBlockName,
  fields: [...labelAndName, width, defaultText, required],
  labels: { plural: 'Text Fields', singular: 'Text' },
}

const TextArea: Block = {
  slug: 'textarea',
  admin: disableBlockName,
  fields: [...labelAndName, width, defaultText, required],
  labels: { plural: 'Text Area Fields', singular: 'Text Area' },
}

const NumberBlock: Block = {
  slug: 'number',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    {
      name: 'defaultValue',
      type: 'number',
      admin: { hidden: true },
      label: 'Default Value',
    },
    required,
  ],
  labels: { plural: 'Number Fields', singular: 'Number' },
}

const Email: Block = {
  slug: 'email',
  admin: disableBlockName,
  fields: [...labelAndName, width, required],
  labels: { plural: 'Email Fields', singular: 'Email' },
}

const State: Block = {
  slug: 'state',
  admin: disableBlockName,
  fields: [...labelAndName, width, required],
  labels: { plural: 'State Fields', singular: 'State' },
}

const Country: Block = {
  slug: 'country',
  admin: disableBlockName,
  fields: [...labelAndName, width, required],
  labels: { plural: 'Country Fields', singular: 'Country' },
}

const Checkbox: Block = {
  slug: 'checkbox',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    required,
    {
      name: 'defaultValue',
      type: 'checkbox',
      admin: { hidden: true },
      label: 'Checked by default',
    },
  ],
  labels: { plural: 'Checkbox Fields', singular: 'Checkbox' },
}

const DateBlock: Block = {
  slug: 'date',
  admin: disableBlockName,
  fields: [
    ...labelAndName,
    width,
    required,
    {
      name: 'defaultValue',
      type: 'date',
      admin: { hidden: true },
      label: 'Default Value',
    },
  ],
  labels: { plural: 'Date Fields', singular: 'Date' },
}

const Message: Block = {
  slug: 'message',
  admin: disableBlockName,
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
    admin: disableBlockName,
    fields: [
      ...labelAndName,
      width,
      {
        name: 'basePrice',
        type: 'number',
        label: 'Base Price',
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
