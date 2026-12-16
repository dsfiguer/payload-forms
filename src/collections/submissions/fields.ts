import type { Field, GroupField, TextField } from 'payload'

import { isAdminUser } from '../access.js'

/** Set by `handlePayment` on the server; field access runs before it, so the output is kept. */
const serverOnlyAccess: NonNullable<TextField['access']> = {
  create: () => false,
  update: () => false,
}

export const defaultPaymentFields: Field = {
  name: 'payment',
  type: 'group',
  fields: [
    {
      name: 'field',
      type: 'text',
      label: 'Field',
    },
    {
      name: 'status',
      type: 'text',
      access: serverOnlyAccess,
      label: 'Status',
    },
    {
      name: 'amount',
      type: 'number',
      access: serverOnlyAccess,
      admin: {
        description: 'Amount in cents',
      },
    },
    {
      name: 'paymentProcessor',
      type: 'text',
    },
    {
      name: 'creditCard',
      type: 'group',
      fields: [
        {
          name: 'token',
          type: 'text',
          label: 'token',
        },
        {
          name: 'brand',
          type: 'text',
          label: 'Brand',
        },
        {
          name: 'number',
          type: 'text',
          label: 'Number',
        },
      ],
      label: 'Credit Card',
    },
  ],
}

/**
 * Written on the server only. The respondent gets a copy in the create response, as the form
 * allows.
 */
export const resultField: GroupField = {
  name: 'result',
  type: 'group',
  access: {
    create: () => false,
    read: isAdminUser,
    update: () => false,
  },
  admin: {
    readOnly: true,
  },
  fields: [
    { name: 'score', type: 'number' },
    { name: 'maxScore', type: 'number' },
    { name: 'percentage', type: 'number' },
    { name: 'passed', type: 'checkbox' },
    {
      name: 'outcome',
      type: 'group',
      fields: [
        { name: 'title', type: 'text' },
        { name: 'description', type: 'textarea' },
      ],
    },
  ],
  label: 'Result',
}
