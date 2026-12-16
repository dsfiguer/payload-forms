import { Gutter, SetDocumentStepNav } from '@payloadcms/ui'
import type { DocumentViewServerProps } from 'payload'
import type { ReactElement } from 'react'

import { createResultsAccumulator } from '../results/aggregateResults.js'
import type {
  CheckboxQuestionSummary,
  ChoiceQuestionSummary,
  NumberQuestionSummary,
  QuestionSummary,
  ResultsSummary,
  TextQuestionSummary,
} from '../results/aggregateResults.js'
import { loadSubmissionRows, resultsRowLimit } from '../results/loadSubmissionRows.js'
import type { FormBlock, FormType } from '../types.js'
import { allFormTypes } from '../types.js'

import styles from './FormResultsView.module.css'

type FormResultsViewProps = DocumentViewServerProps & {
  submissionsSlug?: string
}

const defaultSubmissionsSlug = 'form-submissions'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const blocksOf = (doc: unknown): FormBlock[] => {
  const fields = isRecord(doc) ? doc.fields : undefined
  return Array.isArray(fields)
    ? (fields as unknown[]).filter(
        (field): field is FormBlock => isRecord(field) && typeof field.blockType === 'string',
      )
    : []
}

const formTypeOf = (doc: unknown): FormType | undefined => {
  const value = isRecord(doc) ? doc.formType : undefined
  return allFormTypes.find((formType) => formType === value)
}

const formatCount = (count: number): string => count.toLocaleString('en')

const formatNumber = (value: null | number): string =>
  value === null ? 'None' : value.toLocaleString('en', { maximumFractionDigits: 2 })

const Message = ({ children, title }: { children: string; title: string }): ReactElement => (
  <p className={styles.message}>
    <span className={styles.messageTitle}>{title}</span>
    {children}
  </p>
)

const Stat = ({
  detail,
  label,
  value,
}: {
  detail?: string
  label: string
  value: string
}): ReactElement => (
  <div className={styles.stat}>
    <dt className={styles.statLabel}>{label}</dt>
    <dd className={styles.statValue}>{value}</dd>
    {detail ? <dd className={styles.statDetail}>{detail}</dd> : null}
  </div>
)

const Bar = ({ isCorrect, percent }: { isCorrect?: boolean; percent: number }): ReactElement => (
  <span aria-hidden="true" className={styles.bar}>
    <span
      className={[styles.fill, isCorrect && styles.fillCorrect].filter(Boolean).join(' ')}
      style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
    />
  </span>
)

const CountRow = ({
  badges,
  count,
  isCorrect,
  label,
  percent,
}: {
  badges?: ReactElement | null
  count: number
  isCorrect?: boolean
  label: string
  percent: number
}): ReactElement => (
  <li className={styles.row}>
    <span className={styles.rowText}>
      <span className={styles.rowLabel}>
        {label}
        {badges}
      </span>
      <span className={styles.rowCount}>
        {formatCount(count)} ({percent}%)
      </span>
    </span>
    <Bar isCorrect={isCorrect} percent={percent} />
  </li>
)

const ChoiceSummary = ({ question }: { question: ChoiceQuestionSummary }): ReactElement => (
  <ul className={styles.rows}>
    {question.options.map((option) => (
      <CountRow
        badges={
          option.correct || option.isRemoved ? (
            <>
              {option.correct ? (
                <span className={`${styles.badge} ${styles.badgeCorrect}`}>Correct answer</span>
              ) : null}
              {option.isRemoved ? <span className={styles.badge}>No longer an option</span> : null}
            </>
          ) : null
        }
        count={option.count}
        isCorrect={option.correct}
        key={option.value}
        label={option.label}
        percent={option.percent}
      />
    ))}
  </ul>
)

const NumberSummary = ({ question }: { question: NumberQuestionSummary }): ReactElement => (
  <dl className={styles.numbers}>
    <div>
      <dt>Minimum</dt>
      <dd>{formatNumber(question.min)}</dd>
    </div>
    <div>
      <dt>Average</dt>
      <dd>{formatNumber(question.average)}</dd>
    </div>
    <div>
      <dt>Maximum</dt>
      <dd>{formatNumber(question.max)}</dd>
    </div>
  </dl>
)

const CheckboxSummary = ({ question }: { question: CheckboxQuestionSummary }): ReactElement => (
  <ul className={styles.rows}>
    <CountRow count={question.checked} label="True" percent={question.checkedPercent} />
    <CountRow count={question.unchecked} label="False" percent={question.uncheckedPercent} />
  </ul>
)

const TextSummary = ({ question }: { question: TextQuestionSummary }): ReactElement =>
  question.latest.length === 0 ? (
    <p className={styles.questionMeta}>No answers yet.</p>
  ) : (
    <>
      <p className={styles.questionMeta}>
        Latest {question.latest.length === 1 ? 'answer' : `${question.latest.length} answers`}
      </p>
      <ol className={styles.answers}>
        {question.latest.map((answer, index) => (
          <li className={styles.answer} key={`${index}-${answer}`}>
            {answer}
          </li>
        ))}
      </ol>
    </>
  )

const QuestionBody = ({ question }: { question: QuestionSummary }): ReactElement => {
  switch (question.kind) {
    case 'checkbox': {
      return <CheckboxSummary question={question} />
    }
    case 'choice': {
      return <ChoiceSummary question={question} />
    }
    case 'number': {
      return <NumberSummary question={question} />
    }
    default: {
      return <TextSummary question={question} />
    }
  }
}

const Totals = ({
  formType,
  summary,
}: {
  formType: FormType | undefined
  summary: ResultsSummary
}): ReactElement => {
  const { totals } = summary
  return (
    <>
      <dl className={styles.stats}>
        <Stat label="Submissions" value={formatCount(totals.submissions)} />
        {formType === 'quiz' || formType === 'assessment' ? (
          <Stat
            label="Average score"
            value={totals.averagePercentage === null ? 'None' : `${totals.averagePercentage}%`}
          />
        ) : null}
        {formType === 'quiz' ? (
          <Stat
            detail={
              totals.passed === null ? 'No pass mark set.' : `of ${formatCount(totals.passable)}`
            }
            label="Passed"
            value={totals.passed === null ? 'None' : formatCount(totals.passed)}
          />
        ) : null}
      </dl>
      {formType === 'assessment' && totals.outcomes.length > 0 ? (
        <section aria-labelledby="results-outcomes">
          <h3 id="results-outcomes">Outcomes</h3>
          <ul className={styles.outcomes}>
            {totals.outcomes.map((outcome) => (
              <CountRow
                count={outcome.count}
                key={outcome.title}
                label={outcome.title}
                percent={
                  totals.scored === 0
                    ? 0
                    : Math.round((outcome.count / totals.scored) * 10_000) / 100
                }
              />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

/**
 * The Results tab of a form: totals and per-question counts over its submissions, read with the
 * signed-in user's own access.
 */
export const FormResultsView = async ({
  doc,
  initPageResult,
  submissionsSlug = defaultSubmissionsSlug,
}: FormResultsViewProps): Promise<ReactElement> => {
  const formId =
    isRecord(doc) && (typeof doc.id === 'string' || typeof doc.id === 'number') ? doc.id : undefined
  const { collectionConfig, req } = initPageResult
  const formType = formTypeOf(doc)
  const accumulator = createResultsAccumulator({
    answerKeys: isRecord(doc) ? doc.answerKeys : undefined,
    blocks: blocksOf(doc),
    formType,
  })

  const loaded =
    formId === undefined
      ? undefined
      : await loadSubmissionRows({
          formId,
          onRows: accumulator.addRows,
          req,
          slug: submissionsSlug,
        })

  const pluralLabel =
    typeof collectionConfig?.labels.plural === 'function'
      ? collectionConfig.labels.plural({ i18n: req.i18n, t: req.t })
      : collectionConfig?.labels.plural

  let body: ReactElement
  if (!loaded) {
    body = (
      <Message title="Save the form first.">Results appear after the form has submissions.</Message>
    )
  } else if (loaded.isDenied) {
    body = (
      <Message title="You cannot read submissions.">
        Ask an administrator for access to this form's submissions.
      </Message>
    )
  } else if (loaded.read === 0) {
    body = (
      <Message title="No submissions yet.">Results appear when someone submits this form.</Message>
    )
  } else {
    const summary = accumulator.summary()
    body = (
      <>
        {loaded.isTruncated ? (
          <p className={styles.note}>
            This form has {formatCount(loaded.total)} submissions. The results cover the latest{' '}
            {formatCount(resultsRowLimit)}.
          </p>
        ) : null}
        <Totals formType={formType} summary={summary} />
        <ul className={styles.questions}>
          {summary.questions.map((question) => (
            <li className={styles.question} key={question.field}>
              <h3 className={styles.questionTitle}>{question.label}</h3>
              <p className={styles.questionMeta}>
                {formatCount(question.answered)} of {formatCount(summary.totals.submissions)}{' '}
                answered
              </p>
              <QuestionBody question={question} />
            </li>
          ))}
        </ul>
      </>
    )
  }

  return (
    <Gutter className={styles.view}>
      <SetDocumentStepNav
        collectionSlug={collectionConfig?.slug}
        id={formId}
        pluralLabel={pluralLabel}
        useAsTitle={collectionConfig?.admin?.useAsTitle}
        view="Results"
      />
      <h2 className={styles.heading}>Results</h2>
      {body}
    </Gutter>
  )
}
