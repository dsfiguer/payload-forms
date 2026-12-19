export type ComponentName =
  | 'answerKeysSync'
  | 'conditionField'
  | 'conditionValue'
  | 'formResultsView'
  | 'generatedName'
  | 'generatedOptionValue'
  | 'optionAnswerKey'
  | 'paymentFieldToUse'
  | 'paymentValueForOperator'
  | 'questionPoints'

export const componentPaths: Readonly<Record<ComponentName, string>> = {
  answerKeysSync: '@dsfiguer/payload-forms/client#AnswerKeysSync',
  conditionField: '@dsfiguer/payload-forms/client#ConditionField',
  conditionValue: '@dsfiguer/payload-forms/client#ConditionValue',
  formResultsView: '@dsfiguer/payload-forms/rsc#FormResultsView',
  generatedName: '@dsfiguer/payload-forms/client#GeneratedName',
  generatedOptionValue: '@dsfiguer/payload-forms/client#GeneratedOptionValue',
  optionAnswerKey: '@dsfiguer/payload-forms/client#OptionAnswerKey',
  paymentFieldToUse: '@dsfiguer/payload-forms/client#PaymentFieldToUse',
  paymentValueForOperator: '@dsfiguer/payload-forms/client#PaymentValueForOperator',
  questionPoints: '@dsfiguer/payload-forms/client#QuestionPoints',
}

export const allComponentPaths: readonly string[] = Object.values(componentPaths)

export const resultsViewKey = 'formResults'
export const resultsViewPath = '/results'
