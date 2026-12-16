export type FormType = 'form' | 'survey' | 'quiz' | 'assessment'

export const allFormTypes: readonly FormType[] = ['form', 'survey', 'quiz', 'assessment']

export type RespondentResultMode = 'none' | 'score' | 'answers'

export const allRespondentResultModes: readonly RespondentResultMode[] = [
  'none',
  'score',
  'answers',
]

export type ConditionOperator =
  | 'contains'
  | 'equals'
  | 'greaterThan'
  | 'isAnswered'
  | 'isNotAnswered'
  | 'lessThan'
  | 'notEquals'

export type ShowIfMatch = 'all' | 'any'

export type Condition = {
  field: string
  id?: null | string
  operator: ConditionOperator
  value?: null | string
}

export type FormOption = {
  id?: null | string
  label?: null | string
  value: string
}

export type PriceCondition = {
  condition?: 'equals' | 'hasValue' | 'notEquals' | null
  fieldToUse?: null | string
  id?: null | string
  operator?: 'add' | 'divide' | 'multiply' | 'subtract' | null
  valueForCondition?: null | string
  valueForOperator?: null | number | string
  valueType?: 'static' | 'valueOfField' | null
}

export type PaymentField = {
  basePrice: number
  blockName?: string
  blockType: 'payment'
  defaultValue?: string
  label?: string
  name: string
  paymentProcessor: string
  priceConditions: PriceCondition[]
  required?: boolean
  width?: number
}

export type FieldValues = {
  [key: string]: boolean | null | number | string | undefined
}

/**
 * One block of a form's `fields` list. Built-in blocks, custom blocks and the `step` block all
 * share this shape. Properties a block type does not have are absent.
 */
export type FormBlock = {
  basePrice?: null | number
  blockName?: null | string
  blockType: string
  defaultValue?: boolean | null | number | string
  description?: null | string
  id?: null | string
  label?: null | string
  max?: null | number
  maxLabel?: null | string
  message?: unknown
  min?: null | number
  minLabel?: null | string
  name?: null | string
  options?: FormOption[] | null
  paymentProcessor?: null | string
  priceConditions?: null | PriceCondition[]
  required?: boolean | null
  showIf?: Condition[] | null
  showIfMatch?: null | ShowIfMatch
  title?: null | string
  width?: null | number
}

/**
 * One value an answer can have when it comes from the browser or a request. Stored answers are
 * always strings.
 */
export type AnswerValue = boolean | null | number | string | string[]

/**
 * Values by field name. A `Map` because field names come from the respondent.
 */
export type AnswerValues = ReadonlyMap<string, unknown>

export type SubmissionValue = {
  field: string
  value: unknown
}

export type StoredAnswer = {
  field: string
  value: string
}

export type AnswerKeyOptionPoints = {
  points: number
  value: string
}

/**
 * Scoring data for one question. Stored in the form's `answerKeys` json field, never inside the
 * blocks.
 */
export type AnswerKey = {
  correct?: null | string[]
  field: string
  optionPoints?: AnswerKeyOptionPoints[] | null
  points?: null | number
}

export type Outcome = {
  description?: null | string
  fromScore: number
  title: string
}

export type ResultOutcome = {
  description: null | string
  title: string
}

export type FormResult = {
  maxScore: number
  outcome: null | ResultOutcome
  passed: boolean | null
  percentage: number
  score: number
}

/**
 * The result as the respondent receives it in the create response.
 */
export type RespondentResult = {
  maxScore?: number
  outcome?: null | ResultOutcome
  passed?: boolean | null
  percentage?: number
  score?: number
}

export type ReviewEntry = {
  correct: boolean
  correctValues: string[]
  field: string
}

export type Redirect = {
  reference?: {
    relationTo: string
    value: unknown
  }
  type: 'custom' | 'reference'
  url: string
}

export type Email = {
  bcc?: string
  cc?: string
  emailFrom: string
  emailTo: string
  message?: unknown
  replyTo?: string
  subject: string
}

export type FormattedEmail = {
  bcc?: string
  cc?: string
  from: string
  html: string
  replyTo: string
  subject: string
  to: string
}

/**
 * A form as a frontend reads it over the API. `answerKeys` and `outcomes` are admin-only and
 * absent here.
 */
export type Form = {
  confirmationMessage?: unknown
  confirmationType?: 'message' | 'redirect'
  emails?: Email[]
  fields: FormBlock[]
  formType?: FormType | null
  id: number | string
  passMark?: null | number
  redirect?: Redirect
  respondentResult?: null | RespondentResultMode
  submitButtonLabel?: string
  title: string
}

export type FormSubmission = {
  form: Form | number | string
  id?: number | string
  result?: RespondentResult
  review?: ReviewEntry[]
  submissionData: SubmissionValue[]
}
