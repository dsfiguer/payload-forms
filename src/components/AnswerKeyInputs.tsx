'use client'
import { CheckIcon } from '@payloadcms/ui'
import type { ReactElement } from 'react'
import { useId, useState } from 'react'

import styles from './AnswerKeyControls.module.css'

type CorrectCheckboxProps = {
  /** Longer name for assistive technology; starts with the visible label. */
  accessibleName?: string
  checked: boolean
  disabled: boolean
  hintId?: string
  label: string
  onChange: (checked: boolean) => void
}

/**
 * Payload's checkbox markup, with a controlled input: ticking one option can clear another, and
 * the input in the DOM has to follow.
 */
export const CorrectCheckbox = ({
  accessibleName,
  checked,
  disabled,
  hintId,
  label,
  onChange,
}: CorrectCheckboxProps): ReactElement => {
  const inputId = useId()
  return (
    <div
      className={[
        'checkbox-input',
        checked && 'checkbox-input--checked',
        disabled && 'checkbox-input--read-only',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="checkbox-input__input">
        <input
          aria-describedby={hintId}
          aria-label={accessibleName}
          checked={checked}
          disabled={disabled}
          id={inputId}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        <span className="checkbox-input__icon check">{checked ? <CheckIcon /> : null}</span>
      </div>
      <label className="field-label" htmlFor={inputId}>
        {label}
      </label>
    </div>
  )
}

type PointsInputProps = {
  /** Longer name for assistive technology; starts with the visible label. */
  accessibleName?: string
  disabled: boolean
  hintId?: string
  label: string
  minimum?: number
  onChange: (points: number | undefined) => void
  placeholder?: string
  value: number | undefined
}

const parseDraft = (draft: string): number | undefined => {
  if (draft.trim() === '') {
    return undefined
  }
  const parsed = Number(draft)
  return Number.isFinite(parsed) ? parsed : undefined
}

export const PointsInput = ({
  accessibleName,
  disabled,
  hintId,
  label,
  minimum,
  onChange,
  placeholder,
  value,
}: PointsInputProps): ReactElement => {
  const inputId = useId()
  const [draft, setDraft] = useState(value === undefined ? '' : String(value))
  const [seenValue, setSeenValue] = useState(value)

  if (value !== seenValue) {
    setSeenValue(value)
    if (parseDraft(draft) !== value) {
      setDraft(value === undefined ? '' : String(value))
    }
  }

  const change = (next: string): void => {
    setDraft(next)
    const parsed = parseDraft(next)
    if (next.trim() === '' || parsed !== undefined) {
      if (parsed !== value) {
        onChange(parsed)
      }
    }
  }

  return (
    <div className={`field-type number ${styles.points ?? ''}`}>
      <label className="field-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        aria-describedby={hintId}
        aria-label={accessibleName}
        disabled={disabled}
        id={inputId}
        min={minimum}
        onChange={(event) => change(event.target.value)}
        placeholder={placeholder}
        step="any"
        type="number"
        value={draft}
      />
    </div>
  )
}
