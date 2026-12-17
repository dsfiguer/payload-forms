import type { CollectionAfterChangeHook } from 'payload'

import { loadForm } from '../collections/forms/loadForm.js'
import { isRecord } from '../collections/forms/validators.js'
import type { ResolvedFormsPluginOptions } from '../options.js'
import { parseChoiceList } from '../engine/answerValues.js'
import type { Email, FormattedEmail, FormBlock } from '../types.js'
import type { EmailVariable } from './replaceDoubleCurlys.js'
import { replaceDoubleCurlys } from './replaceDoubleCurlys.js'
import { serializeLexical } from './serializeLexical.js'
import { serializeSlate } from './serializeSlate.js'

type AfterChangeParams = Parameters<CollectionAfterChangeHook>[0]

const readSubmittedAnswers = (
  submissionData: unknown,
  blocks: readonly FormBlock[],
): EmailVariable[] => {
  const multiSelectNames = new Set(
    blocks.filter(({ blockType }) => blockType === 'multiSelect').map(({ name }) => name),
  )
  return (Array.isArray(submissionData) ? (submissionData as unknown[]) : []).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.field !== 'string' || typeof entry.value !== 'string') {
      return []
    }
    const chosen = multiSelectNames.has(entry.field) ? parseChoiceList(entry.value) : undefined
    return [{ field: entry.field, value: chosen ? chosen.join(', ') : entry.value }]
  })
}

const textOrEmpty = (value: unknown): string => {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return ''
}

const readResultVariables = (result: unknown): EmailVariable[] => {
  const stored = isRecord(result) ? result : {}
  const outcome = isRecord(stored.outcome) ? stored.outcome : {}
  return [
    { field: 'result.score', value: textOrEmpty(stored.score) },
    { field: 'result.maxScore', value: textOrEmpty(stored.maxScore) },
    { field: 'result.percentage', value: textOrEmpty(stored.percentage) },
    { field: 'result.passed', value: textOrEmpty(stored.passed) },
    { field: 'result.outcome', value: textOrEmpty(outcome.title) },
  ]
}

const isLexicalValue = (message: unknown): boolean => isRecord(message) && 'root' in message

/**
 * Sends the form's emails after a submission is created. A failed email is logged and does not
 * fail the submission.
 */
export const sendSubmissionEmails = async (
  params: AfterChangeParams,
  options: ResolvedFormsPluginOptions,
): Promise<void> => {
  if (params.operation !== 'create' || options.disabled) {
    return
  }
  const { data, doc, req } = params
  const { payload } = req
  const formSubmissionID = String(doc.id)

  try {
    const form = await loadForm({ id: data?.form, formSlug: options.formSlug, req })
    const emails: Email[] = form?.emails ?? []
    if (emails.length === 0) {
      payload.logger.debug({ msg: 'No emails to send.' })
      return
    }

    const submissionData: EmailVariable[] = [
      ...readSubmittedAnswers(data?.submissionData, form?.blocks ?? []),
      { field: 'formSubmissionID', value: formSubmissionID },
    ]
    const resultVariables = readResultVariables(data?.result)
    const fillAddress = (text: string): string =>
      replaceDoubleCurlys(text, submissionData, resultVariables, 'address')
    const fillSubject = (text: string): string =>
      replaceDoubleCurlys(text, submissionData, resultVariables, 'header')

    const formattedEmails: FormattedEmail[] = emails.map((email) => {
      const emailTo = email.emailTo || options.defaultToEmail || payload.email.defaultFromAddress
      const serializedMessage = isLexicalValue(email.message)
        ? serializeLexical(email.message, submissionData, resultVariables)
        : serializeSlate(email.message, submissionData, resultVariables)

      return {
        bcc: email.bcc ? fillAddress(email.bcc) : '',
        cc: email.cc ? fillAddress(email.cc) : '',
        from: fillAddress(email.emailFrom),
        html: `<div>${serializedMessage}</div>`,
        replyTo: fillAddress(email.replyTo || email.emailFrom),
        subject: fillSubject(email.subject),
        to: fillAddress(emailTo),
      }
    })

    const emailsToSend =
      typeof options.beforeEmail === 'function'
        ? await options.beforeEmail(formattedEmails, params)
        : formattedEmails

    await Promise.all(
      emailsToSend.map(async (email) => {
        try {
          await payload.sendEmail(email)
        } catch (err: unknown) {
          payload.logger.error({
            err,
            msg: `Error while sending email to address: ${email.to}. Email not sent.`,
          })
        }
      }),
    )
  } catch (err: unknown) {
    payload.logger.error({
      err,
      msg: `Error while sending one or more emails in form submission id: ${formSubmissionID}.`,
    })
  }
}
