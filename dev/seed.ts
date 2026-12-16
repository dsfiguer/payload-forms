import type { Payload } from 'payload'

import { devUser } from './helpers/credentials.js'
import type { Form } from './payload-types.js'

type NewForm = Omit<Form, 'createdAt' | 'id' | 'updatedAt'>

const richText = (text: string): NonNullable<Form['confirmationMessage']> => ({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          { type: 'text', detail: 0, format: 0, mode: 'normal', style: '', text, version: 1 },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
  },
})

const options = (...values: string[]): { label: string; value: string }[] =>
  values.map((value) => ({ label: value.replace(/^\w/, (first) => first.toUpperCase()), value }))

const contactForm: NewForm = {
  title: 'Contact form',
  confirmationMessage: richText('Thanks, we will reply soon.'),
  confirmationType: 'message',
  emails: [
    {
      emailFrom: 'dev@payloadcms.com',
      emailTo: 'dev@payloadcms.com',
      message: richText('New message from {{name}} ({{email}}).'),
      replyTo: '{{email}}',
      subject: 'New contact message',
    },
  ],
  fields: [
    { name: 'name', blockType: 'text', label: 'Name', required: true },
    { name: 'email', blockType: 'email', label: 'Email', required: true },
    { name: 'message', blockType: 'textarea', label: 'Message', required: true },
  ],
  formType: 'form',
  submitButtonLabel: 'Send',
}

const survey: NewForm = {
  title: 'Customer survey',
  confirmationMessage: richText('Thanks for your feedback.'),
  confirmationType: 'message',
  fields: [
    {
      name: 'satisfaction',
      blockType: 'scale',
      label: 'How satisfied are you?',
      max: 5,
      maxLabel: 'Very satisfied',
      min: 1,
      minLabel: 'Not at all',
      required: true,
    },
    {
      name: 'channel',
      blockType: 'multiSelect',
      label: 'How did you hear about us?',
      options: options('search', 'friend', 'social'),
    },
    { name: 'comments', blockType: 'textarea', label: 'Anything else?' },
  ],
  formType: 'survey',
}

const quiz: NewForm = {
  title: 'Geography quiz',
  answerKeys: [
    { correct: ['paris'], field: 'capital' },
    { correct: ['nile', 'amazon'], field: 'rivers', points: 2 },
    { correct: ['everest'], field: 'mountain' },
  ],
  confirmationMessage: richText('Quiz received.'),
  confirmationType: 'message',
  fields: [
    {
      blockType: 'step',
      description: 'Start with the easy ones.',
      title: 'Basics',
    },
    {
      name: 'capital',
      blockType: 'radio',
      label: 'Capital of France?',
      options: options('paris', 'rome', 'madrid'),
      required: true,
    },
    {
      name: 'wantsHarder',
      blockType: 'checkbox',
      label: 'Show me the hard questions',
    },
    {
      blockType: 'step',
      description: 'Only for those who asked.',
      showIf: [{ field: 'wantsHarder', operator: 'equals', value: 'true' }],
      title: 'Harder questions',
    },
    {
      name: 'rivers',
      blockType: 'multiSelect',
      label: 'Which are rivers?',
      options: options('nile', 'amazon', 'everest'),
    },
    {
      name: 'mountain',
      blockType: 'select',
      label: 'Highest mountain?',
      options: options('everest', 'k2', 'denali'),
      showIf: [{ field: 'capital', operator: 'isAnswered' }],
    },
  ],
  formType: 'quiz',
  passMark: 50,
  respondentResult: 'answers',
}

const assessment: NewForm = {
  title: 'Stress assessment',
  answerKeys: [
    {
      field: 'sleep',
      optionPoints: [
        { points: 0, value: 'well' },
        { points: 2, value: 'some' },
        { points: 4, value: 'poorly' },
      ],
    },
    {
      field: 'triggers',
      optionPoints: [
        { points: 1, value: 'work' },
        { points: 1, value: 'money' },
        { points: 1, value: 'health' },
      ],
    },
  ],
  confirmationMessage: richText('Assessment received.'),
  confirmationType: 'message',
  fields: [
    {
      name: 'sleep',
      blockType: 'radio',
      label: 'How do you sleep?',
      options: options('well', 'some', 'poorly'),
      required: true,
    },
    {
      name: 'triggers',
      blockType: 'multiSelect',
      label: 'What stresses you?',
      options: options('work', 'money', 'health'),
    },
    {
      name: 'tension',
      blockType: 'scale',
      label: 'Current tension',
      max: 5,
      min: 1,
      required: true,
    },
  ],
  formType: 'assessment',
  outcomes: [
    { description: 'You are doing well.', fromScore: 0, title: 'Low stress' },
    { description: 'Keep an eye on it.', fromScore: 5, title: 'Moderate stress' },
    { description: 'Consider talking to someone.', fromScore: 9, title: 'High stress' },
  ],
  respondentResult: 'score',
}

type SeedAnswers = Record<string, string | string[]>

const quizSubmissions: SeedAnswers[] = [
  { capital: 'paris', wantsHarder: 'true', rivers: ['nile', 'amazon'], mountain: 'everest' },
  { capital: 'paris', wantsHarder: 'true', rivers: ['nile'], mountain: 'k2' },
  {
    capital: 'rome',
    wantsHarder: 'true',
    rivers: ['nile', 'amazon', 'everest'],
    mountain: 'everest',
  },
  { capital: 'paris', wantsHarder: 'false' },
  { capital: 'madrid', wantsHarder: 'false' },
  { capital: 'paris', wantsHarder: 'true', rivers: ['amazon', 'nile'], mountain: 'denali' },
]

const surveySubmissions: SeedAnswers[] = [
  { satisfaction: '5', channel: ['search', 'friend'], comments: 'Fast and clear.' },
  { satisfaction: '4', channel: ['social'], comments: 'Found you through a post.' },
  { satisfaction: '2', channel: ['search'], comments: 'The page was slow to load.' },
  { satisfaction: '5', channel: ['friend'] },
  { satisfaction: '3', channel: ['search', 'social'], comments: 'Fine, nothing special.' },
  { satisfaction: '4', channel: ['friend', 'social', 'search'] },
]

const toSubmissionData = (answers: SeedAnswers): { field: string; value: string }[] =>
  Object.entries(answers).map(([field, value]) => ({
    field,
    value: Array.isArray(value) ? JSON.stringify(value) : value,
  }))

const seedSubmissions = async (
  payload: Payload,
  title: string,
  submissions: SeedAnswers[],
): Promise<void> => {
  const { docs } = await payload.find({
    collection: 'forms',
    limit: 1,
    where: { title: { equals: title } },
  })
  const form = docs[0]
  if (!form) {
    return
  }
  const existing = await payload.count({
    collection: 'form-submissions',
    where: { form: { equals: form.id } },
  })
  if (existing.totalDocs) {
    return
  }
  for (const answers of submissions) {
    await payload.create({
      collection: 'form-submissions',
      data: { form: form.id, submissionData: toSubmissionData(answers) },
    })
  }
}

export const seed = async (payload: Payload): Promise<void> => {
  const { totalDocs } = await payload.count({
    collection: 'users',
    where: {
      email: {
        equals: devUser.email,
      },
    },
  })

  if (!totalDocs) {
    await payload.create({
      collection: 'users',
      data: devUser,
    })
  }

  for (const data of [contactForm, survey, quiz, assessment]) {
    const existing = await payload.count({
      collection: 'forms',
      where: { title: { equals: data.title } },
    })
    if (!existing.totalDocs) {
      await payload.create({ collection: 'forms', data })
    }
  }

  await seedSubmissions(payload, quiz.title, quizSubmissions)
  await seedSubmissions(payload, survey.title, surveySubmissions)
}
