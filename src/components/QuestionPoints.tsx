'use client'
import { useFormFields } from '@payloadcms/ui'
import type { UIFieldClientComponent } from 'payload'
import { useId } from 'react'

import { PointsInput } from './AnswerKeyInputs.js'
import { questionPointsOf, withQuestionPoints } from './answerKeyModel.js'
import { choiceBlockTypes, parentPathOf, readBlockType, readText } from './formBlocks.js'
import { useAnswerKeyAccess, useAnswerKeyStore, useCurrentPath, useFormType } from './formHooks.js'

import styles from './AnswerKeyControls.module.css'

const defaultQuestionPoints = 1

/**
 * "Points for a correct answer" on a quiz choice question. Empty means the default of 1.
 */
export const QuestionPoints: UIFieldClientComponent = ({ path: renderedPath, readOnly }) => {
  const blockPath = parentPathOf(useCurrentPath(renderedPath))
  const hintId = useId()
  const formType = useFormType()
  const blockType = useFormFields(([state]) => readBlockType(state, blockPath))
  const questionName = useFormFields(([state]) => readText(state, `${blockPath}.name`))
  const { canEdit, canView } = useAnswerKeyAccess(readOnly)
  const { entries, update } = useAnswerKeyStore()

  if (!canView || formType !== 'quiz' || !choiceBlockTypes.has(blockType)) {
    return null
  }

  const isIncomplete = questionName.trim() === ''

  return (
    <div className={styles.control}>
      <PointsInput
        disabled={!canEdit || isIncomplete}
        hintId={isIncomplete ? hintId : undefined}
        label="Points for a correct answer"
        minimum={0}
        onChange={(points) =>
          update((current) =>
            withQuestionPoints(
              current,
              questionName,
              points === undefined ? undefined : Math.max(points, 0),
            ),
          )
        }
        placeholder={String(defaultQuestionPoints)}
        value={isIncomplete ? undefined : questionPointsOf(entries, questionName)}
      />
      {isIncomplete ? (
        <p className={styles.hint} id={hintId}>
          Fill in the field name first.
        </p>
      ) : null}
    </div>
  )
}
