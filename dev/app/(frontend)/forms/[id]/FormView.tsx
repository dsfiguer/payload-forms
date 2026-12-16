'use client'

import type { FormBlock, FormSubmission } from '@dsfiguer/payload-forms'
import { useFormSession } from '@dsfiguer/payload-forms/react'
import type { FormSession, FormSessionForm } from '@dsfiguer/payload-forms/react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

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

const scaleNumbers = (block: FormBlock): number[] => {
  const min = block.min ?? 1
  const max = block.max ?? 5
  const numbers: number[] = []
  for (let value = min; value <= max && numbers.length < 21; value += 1) {
    numbers.push(value)
  }
  return numbers
}

const FieldFrame = (props: {
  block: FormBlock
  children: ReactNode
  error: string | undefined
  errorId: string
  hintId: string
  asFieldset?: boolean
  inputId: string
}) => {
  const { asFieldset, block, children, error, errorId, hintId, inputId } = props
  const required = block.required ? <span> (required)</span> : null
  const hint = block.description ? (
    <p className="hint" id={hintId}>
      {block.description}
    </p>
  ) : null
  const message = error ? (
    <p className="error" id={errorId}>
      {error}
    </p>
  ) : null

  if (asFieldset) {
    return (
      <fieldset
        aria-describedby={
          [block.description ? hintId : '', error ? errorId : ''].join(' ').trim() || undefined
        }
        className="field"
      >
        <legend>
          {labelOf(block)}
          {required}
        </legend>
        {hint}
        {children}
        {message}
      </fieldset>
    )
  }
  return (
    <div className="field">
      <label htmlFor={inputId}>
        {labelOf(block)}
        {required}
      </label>
      {hint}
      {children}
      {message}
    </div>
  )
}

const Field = ({
  block,
  prefix,
  session,
}: {
  block: FormBlock
  prefix: string
  session: FormSession
}) => {
  const { errors, setValue, values } = session

  if (block.blockType === 'message') {
    return (
      <div className="field">
        {block.label ? <strong>{block.label}</strong> : null}
        {paragraphsOf(block.message).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    )
  }

  const name = block.name ?? ''
  if (name === '') {
    return null
  }
  const inputId = `${prefix}-${block.id ?? name}`
  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const error = errors[name]
  const value = values[name]
  const frame = { block, error, errorId, hintId, inputId }
  const describedBy =
    [block.description ? hintId : '', error ? errorId : ''].join(' ').trim() || undefined
  const common = {
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': block.required ? true : undefined,
    id: inputId,
    name,
  }
  const groupInput = {
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
  }
  const options = block.options ?? []

  switch (block.blockType) {
    case 'checkbox': {
      return (
        <div className="field">
          <label className="choice" htmlFor={inputId}>
            <input
              {...common}
              checked={value === true}
              onChange={(event) => setValue(name, event.target.checked)}
              type="checkbox"
            />
            <span>
              {labelOf(block)}
              {block.required ? ' (required)' : ''}
            </span>
          </label>
          {block.description ? (
            <p className="hint" id={hintId}>
              {block.description}
            </p>
          ) : null}
          {error ? (
            <p className="error" id={errorId}>
              {error}
            </p>
          ) : null}
        </div>
      )
    }
    case 'multiSelect': {
      const chosen = Array.isArray(value) ? value : []
      return (
        <FieldFrame {...frame} asFieldset>
          {options.map((option) => (
            <label className="choice" key={option.value}>
              <input
                {...groupInput}
                checked={chosen.includes(option.value)}
                name={name}
                onChange={(event) =>
                  setValue(
                    name,
                    event.target.checked
                      ? [...chosen, option.value]
                      : chosen.filter((entry) => entry !== option.value),
                  )
                }
                type="checkbox"
                value={option.value}
              />
              {option.label || option.value}
            </label>
          ))}
        </FieldFrame>
      )
    }
    case 'radio': {
      return (
        <FieldFrame {...frame} asFieldset>
          {options.map((option) => (
            <label className="choice" key={option.value}>
              <input
                {...groupInput}
                checked={value === option.value}
                name={`${prefix}-${name}`}
                onChange={() => setValue(name, option.value)}
                type="radio"
                value={option.value}
              />
              {option.label || option.value}
            </label>
          ))}
        </FieldFrame>
      )
    }
    case 'scale': {
      return (
        <FieldFrame {...frame} asFieldset>
          <div className="scale">
            {scaleNumbers(block).map((number) => (
              <label className="choice" key={number}>
                <input
                  {...groupInput}
                  checked={value === String(number)}
                  name={`${prefix}-${name}`}
                  onChange={() => setValue(name, String(number))}
                  type="radio"
                  value={String(number)}
                />
                {number}
              </label>
            ))}
          </div>
          {block.minLabel || block.maxLabel ? (
            <p className="hint">
              {block.minLabel} to {block.maxLabel}
            </p>
          ) : null}
        </FieldFrame>
      )
    }
    case 'select': {
      return (
        <FieldFrame {...frame}>
          <select
            {...common}
            onChange={(event) => setValue(name, event.target.value)}
            value={typeof value === 'string' ? value : ''}
          >
            <option value="">Choose one</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label || option.value}
              </option>
            ))}
          </select>
        </FieldFrame>
      )
    }
    case 'textarea': {
      return (
        <FieldFrame {...frame}>
          <textarea
            {...common}
            onChange={(event) => setValue(name, event.target.value)}
            rows={4}
            value={typeof value === 'string' ? value : ''}
          />
        </FieldFrame>
      )
    }
    default: {
      const type =
        block.blockType === 'email' || block.blockType === 'date' || block.blockType === 'number'
          ? block.blockType
          : 'text'
      return (
        <FieldFrame {...frame}>
          <input
            {...common}
            onChange={(event) => setValue(name, event.target.value)}
            type={type}
            value={typeof value === 'string' ? value : ''}
          />
        </FieldFrame>
      )
    }
  }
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
  const prefix = useId()
  const session = useFormSession({ form })
  const { formError, isFirstStep, isLastStep, status, step, stepIndex, steps, submission } = session
  const headingRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)
  const errorCount = Object.keys(session.errors).length

  useEffect(() => {
    if (focusRequest === 0) {
      return
    }
    const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ;(firstInvalid ?? summaryRef.current)?.focus()
  }, [focusRequest])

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
          <Field
            block={block}
            key={block.id ?? `${block.name}-${index}`}
            prefix={prefix}
            session={session}
          />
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
