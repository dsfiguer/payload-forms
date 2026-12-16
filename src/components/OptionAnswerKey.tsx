'use client'
import { useFormFields } from '@payloadcms/ui'
import type { UIFieldClientComponent } from 'payload'
import { useId } from 'react'

import { CorrectCheckbox, PointsInput } from './AnswerKeyInputs.js'
import {
  isCorrectOption,
  optionPointsOf,
  withCorrectOption,
  withOptionPoints,
} from './answerKeyModel.js'
import {
  choiceBlockTypes,
  parentPathOf,
  readBlockType,
  readText,
  singleChoiceBlockTypes,
} from './formBlocks.js'
import { useAnswerKeyAccess, useAnswerKeyStore, useCurrentPath, useFormType } from './formHooks.js'

import styles from './AnswerKeyControls.module.css'

/**
 * Beside each option of a radio, select or multi select question: "Correct answer" in a quiz,
 * "Points" in an assessment. Reads and writes the form's `answerKeys` field.
 */
export const OptionAnswerKey: UIFieldClientComponent = ({ path: renderedPath, readOnly }) => {
  const path = useCurrentPath(renderedPath)
  const optionPath = parentPathOf(path)
  const blockPath = parentPathOf(path, 3)
  const hintId = useId()
  const formType = useFormType()
  const blockType = useFormFields(([state]) => readBlockType(state, blockPath))
  const questionName = useFormFields(([state]) => readText(state, `${blockPath}.name`))
  const optionValue = useFormFields(([state]) => readText(state, `${optionPath}.value`))
  const { canEdit, canView } = useAnswerKeyAccess(readOnly)
  const { entries, update } = useAnswerKeyStore()

  const isQuiz = formType === 'quiz'
  if (!canView || !(isQuiz || formType === 'assessment') || !choiceBlockTypes.has(blockType)) {
    return null
  }

  const isIncomplete = questionName.trim() === '' || optionValue.trim() === ''
  const isDisabled = !canEdit || isIncomplete
  const hint = isIncomplete ? (
    <p className={styles.hint} id={hintId}>
      Fill in the field name and this option's value first.
    </p>
  ) : null

  if (isQuiz) {
    return (
      <div className={styles.control}>
        <div className={styles.checkboxRow}>
          <CorrectCheckbox
            accessibleName={`Correct answer: ${optionValue || 'new option'}`}
            checked={!isIncomplete && isCorrectOption(entries, questionName, optionValue)}
            disabled={isDisabled}
            hintId={isIncomplete ? hintId : undefined}
            label="Correct answer"
            onChange={(checked) =>
              update((current) =>
                withCorrectOption(
                  current,
                  questionName,
                  optionValue,
                  checked,
                  singleChoiceBlockTypes.has(blockType),
                ),
              )
            }
          />
        </div>
        {hint}
      </div>
    )
  }

  return (
    <div className={styles.control}>
      <PointsInput
        accessibleName={`Points: ${optionValue || 'new option'}`}
        disabled={isDisabled}
        hintId={isIncomplete ? hintId : undefined}
        label="Points"
        onChange={(points) =>
          update((current) => withOptionPoints(current, questionName, optionValue, points))
        }
        placeholder="0"
        value={isIncomplete ? undefined : optionPointsOf(entries, questionName, optionValue)}
      />
      {hint}
    </div>
  )
}
