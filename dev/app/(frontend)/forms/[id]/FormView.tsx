'use client'

import type { FormBlock, FormSubmission } from '@dsfiguer/payload-forms'
import { useFormSession } from '@dsfiguer/payload-forms/react'
import type { FieldProps, FieldRenderers, FormSessionForm } from '@dsfiguer/payload-forms/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import type { Form as DevForm } from '../../../../payload-types.js'
import { PlainLink } from '../../PlainLink.js'

type FormViewProps = {
  confirmationMessage?: unknown
  confirmationType: 'message' | 'redirect'
  form: FormSessionForm
  redirectUrl?: string
  submitButtonLabel?: string
  title: string
}

const maxRichTextDepth = 20

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const textOf = (node: unknown, depth = 0): string => {
  if (!isRecord(node) || depth > maxRichTextDepth) {
    return ''
  }
  if (typeof node.text === 'string') {
    return node.text
  }
  const { children } = node
  return Array.isArray(children) ? children.map((child) => textOf(child, depth + 1)).join('') : ''
}

const paragraphsOf = (richText: unknown): string[] => {
  const root = isRecord(richText) ? richText.root : undefined
  const top = Array.isArray(richText) ? richText : isRecord(root) ? root.children : undefined
  return Array.isArray(top) ? top.map((node) => textOf(node)).filter((text) => text !== '') : []
}

const labelOf = (block: FormBlock): string => block.label || block.name || ''

const RequiredMark = ({ field }: { field: FieldProps }) =>
  field.required ? <span> (required)</span> : null

const Description = ({ field }: { field: FieldProps }) =>
  field.description ? (
    <p className="hint" {...field.descriptionProps}>
      {field.description}
    </p>
  ) : null

const ErrorMessage = ({ field }: { field: FieldProps }) =>
  field.error ? (
    <p className="error" {...field.errorProps}>
      {field.error}
    </p>
  ) : null

const FieldFrame = ({ children, field }: { children: ReactNode; field: FieldProps }) => (
  <div className="field">
    <label {...field.labelProps}>
      {field.label}
      <RequiredMark field={field} />
    </label>
    <Description field={field} />
    {children}
    <ErrorMessage field={field} />
  </div>
)

const GroupFrame = ({ children, field }: { children: ReactNode; field: FieldProps }) => (
  <fieldset className="field" {...field.groupProps}>
    <legend id={field.labelProps.id}>
      {field.label}
      <RequiredMark field={field} />
    </legend>
    <Description field={field} />
    {children}
    <ErrorMessage field={field} />
  </fieldset>
)

const renderOptions = (field: FieldProps): ReactNode =>
  field.options.map((option) => (
    <label className="choice" key={option.value}>
      <input {...option.inputProps} />
      {option.label}
    </label>
  ))

const renderTextInput = (field: FieldProps): ReactNode => (
  <FieldFrame field={field}>
    <input {...field.inputProps} />
  </FieldFrame>
)

const renderGroup = (field: FieldProps): ReactNode => (
  <GroupFrame field={field}>{renderOptions(field)}</GroupFrame>
)

const renderSelect = (field: FieldProps): ReactNode => (
  <FieldFrame field={field}>
    <select {...field.inputProps}>
      <option value="">Choose one</option>
      {field.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </FieldFrame>
)

const renderers = {
  checkbox: (field) => (
    <div className="field">
      <label className="choice" htmlFor={field.inputProps.id}>
        <input {...field.inputProps} />
        <span>
          {field.label}
          {field.required ? ' (required)' : ''}
        </span>
      </label>
      <Description field={field} />
      <ErrorMessage field={field} />
    </div>
  ),
  country: renderTextInput,
  date: renderTextInput,
  email: renderTextInput,
  message: (field, block) => (
    <div className="field">
      {field.label ? <strong>{field.label}</strong> : null}
      {paragraphsOf(block.message).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  ),
  multiSelect: renderGroup,
  number: renderTextInput,
  payment: renderTextInput,
  radio: renderGroup,
  scale: (field, block) => (
    <GroupFrame field={field}>
      <div className="scale">{renderOptions(field)}</div>
      {block.minLabel || block.maxLabel ? (
        <p className="hint">
          {block.minLabel} to {block.maxLabel}
        </p>
      ) : null}
    </GroupFrame>
  ),
  select: renderSelect,
  state: renderTextInput,
  text: renderTextInput,
  textarea: (field) => (
    <FieldFrame field={field}>
      <textarea {...field.inputProps} rows={4} />
    </FieldFrame>
  ),
} satisfies FieldRenderers<NonNullable<DevForm['fields']>[number], ReactNode>

type RenderField = (field: FieldProps, block: FormBlock) => ReactNode

// Each renderer takes its own block type; looking one up by `blockType` is what pairs them.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const renderersByType = renderers as unknown as Readonly<Record<string, RenderField>>

const renderField = (field: FieldProps): ReactNode => {
  const { blockType } = field.block
  const render = Object.hasOwn(renderersByType, blockType) ? renderersByType[blockType] : undefined
  return render ? render(field, field.block) : null
}

const Outcome = ({ blocks, submission }: { blocks: FormBlock[]; submission: FormSubmission }) => {
  const { result, review } = submission
  const blockByName = new Map(blocks.map((block) => [block.name ?? '', block]))
  return (
    <>
      {result && Object.keys(result).length > 0 ? (
        <section aria-labelledby="result-heading">
          <h2 id="result-heading">Result</h2>
          {result.score === undefined ? null : (
            <p>
              Score: {result.score} of {result.maxScore} ({result.percentage}%)
            </p>
          )}
          {result.passed === undefined || result.passed === null ? null : (
            <p>{result.passed ? 'Passed' : 'Not passed'}</p>
          )}
          {result.outcome ? (
            <>
              <h3>{result.outcome.title}</h3>
              {result.outcome.description ? <p>{result.outcome.description}</p> : null}
            </>
          ) : null}
        </section>
      ) : null}
      {review && review.length > 0 ? (
        <section aria-labelledby="review-heading">
          <h2 id="review-heading">Review</h2>
          <ul>
            {review.map((entry) => {
              const block = blockByName.get(entry.field)
              const labels = entry.correctValues.map(
                (correct) =>
                  block?.options?.find((option) => option.value === correct)?.label || correct,
              )
              return (
                <li key={entry.field}>
                  {block ? labelOf(block) : entry.field}: {entry.correct ? 'correct' : 'wrong'}
                  {entry.correct ? '' : `. Right answer: ${labels.join(', ')}`}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </>
  )
}

export const FormView = (props: FormViewProps) => {
  const { confirmationMessage, confirmationType, form, redirectUrl, submitButtonLabel, title } =
    props
  const session = useFormSession({ form })
  const {
    formError,
    getFieldProps,
    isFirstStep,
    isLastStep,
    status,
    step,
    stepIndex,
    steps,
    submission,
  } = session
  const headingRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)
  const errorCount = Object.keys(session.errors).length

  useEffect(() => {
    if (focusRequest === 0) {
      return
    }
    const firstInvalid = formRef.current?.querySelector<HTMLElement>(
      'input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"], [aria-invalid="true"] input',
    )
    ;(firstInvalid ?? summaryRef.current)?.focus()
  }, [focusRequest])

  const renderBlock = (block: FormBlock): ReactNode => {
    const field = getFieldProps(block)
    return field ? renderField(field) : null
  }

  if (status === 'submitted' && submission) {
    return (
      <>
        <h1>{title}</h1>
        <section aria-labelledby="done-heading">
          <h2 id="done-heading">Thank you</h2>
          {confirmationType === 'redirect' && redirectUrl ? (
            <p>
              Continue to <a href={redirectUrl}>{redirectUrl}</a>
            </p>
          ) : (
            paragraphsOf(confirmationMessage).map((paragraph) => <p key={paragraph}>{paragraph}</p>)
          )}
        </section>
        <Outcome blocks={form.fields} submission={submission} />
        <p>
          <PlainLink href="/forms">Back to all forms</PlainLink>
        </p>
      </>
    )
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (isLastStep) {
      void session.submit().then((submitted) => {
        if (!submitted) {
          setFocusRequest((count) => count + 1)
        }
      })
    } else if (session.next()) {
      headingRef.current?.focus()
    } else {
      setFocusRequest((count) => count + 1)
    }
  }

  return (
    <>
      <h1>{title}</h1>
      <form noValidate onSubmit={onSubmit} ref={formRef}>
        {step ? (
          <>
            <h2 ref={headingRef} tabIndex={-1}>
              {steps.length > 1 ? `Step ${stepIndex + 1} of ${steps.length}` : 'Questions'}
              {step.title ? `: ${step.title}` : ''}
            </h2>
            {step.description ? <p className="hint">{step.description}</p> : null}
          </>
        ) : null}
        {session.visibleFields.map((block, index) => (
          <Fragment key={block.id ?? `${block.name}-${index}`}>{renderBlock(block)}</Fragment>
        ))}
        <div ref={summaryRef} role="alert" tabIndex={-1}>
          {formError ? <p className="error">{formError}</p> : null}
          {errorCount > 0 ? (
            <p className="error">
              {errorCount === 1
                ? '1 answer needs attention.'
                : `${errorCount} answers need attention.`}
            </p>
          ) : null}
        </div>
        <div className="actions">
          {isFirstStep ? null : (
            <button
              onClick={() => {
                if (session.back()) {
                  headingRef.current?.focus()
                }
              }}
              type="button"
            >
              Back
            </button>
          )}
          {isLastStep ? (
            <button disabled={status === 'submitting'} type="submit">
              {status === 'submitting' ? 'Sending' : submitButtonLabel || 'Submit'}
            </button>
          ) : (
            <button type="submit">Next</button>
          )}
        </div>
      </form>
    </>
  )
}
