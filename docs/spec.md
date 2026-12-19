# payload-forms spec

## 1. Name and purpose
Package `@dsfiguer/payload-forms`. Public repo.
A form builder that works like Payload's official one, plus surveys, quizzes and scored assessments with steps and conditional questions.
Standalone: no dependency on `@payloadcms/plugin-form-builder`. Parts derived from it (MIT) keep its copyright and permission notice in `THIRD_PARTY_NOTICES.md`, included in the package.

## 2. Config options

```ts
import { formsPlugin } from '@dsfiguer/payload-forms'
plugins: [formsPlugin()]
```

Options marked O have the official plugin's name, type and meaning.

| Option | Type | Default | What it does | Validation |
|---|---|---|---|---|
| `formTypes` | `('form' \| 'survey' \| 'quiz' \| 'assessment')[]` | all four | Types an editor can pick. With one entry the selector is hidden | Non-empty, known values, no duplicates |
| `fields` O | `Record<string, boolean \| Partial<Block>>` | all on except `payment` | Turn field blocks on or off, override them, or add a custom block | Known key: boolean or object. Other key: object with `slug` and `fields`. `upload: true` or object is rejected |
| `formOverrides` O | `Partial<CollectionConfig>` with `fields({ defaultFields })` | `{}` | Changes the forms collection | Object; `fields` a function |
| `formSubmissionOverrides` O | same | `{}` | Changes the submissions collection | Same; slug must differ from the forms slug |
| `beforeEmail` O | `(emails, afterChangeParams) => emails` | none | Change emails before sending | Function |
| `defaultToEmail` O | `string` | email adapter's default from address | Recipient when an email has none | Non-empty string |
| `handlePayment` O | `(beforeChangeParams) => data \| void` | none | Called before a submission is saved | Function |
| `redirectRelationships` O | `string[]` | none | Collections a redirect can point to | Array of non-empty strings |
| `disabled` | `boolean` | `false` | See behaviour | Boolean |

Unknown options are rejected. `uploadCollections` gets its own message.

Exports: root `formsPlugin`, `fields`, `getPaymentTotal` and types; `/client` admin client components; `/rsc` the Results view; `/react` the `useFormSession` hook.

## 3. Behaviour

### Collections
- `forms` and `form-submissions`, with the official field names and block slugs of 3.96.0, so data made with the official plugin keeps working.
- Default access, changeable through the overrides (admin users are users of `config.admin.user`): anyone reads forms and creates submissions; only admin users create, update and delete forms, read their emails, and read and delete submissions; nobody updates submissions. The official plugin lets any logged-in user manage forms and delete submissions.
- Registering this and the official plugin together needs other slugs, set through the overrides. On Postgres and SQLite a forms slug of at most 18 characters is safe (15 with `payment` on); Payload throws on table or enum names over 63 characters.

### Added to `forms`
- `formType` (select, default `form`, or the first entry of `formTypes` when `form` is not listed).
- `passMark` (number 0 to 100, percent, optional, quiz only).
- `respondentResult` (select: `none`, `score` (default), `answers`; quiz and assessment; `answers` is for quizzes only and acts as `score` on an assessment).
- `outcomes` (array, assessment only, admin-only read): `title` (localized, required), `fromScore` (number, required, unique), `description` (textarea, localized). The respondent gets the outcome with the highest `fromScore` at or below their score.
- `answerKeys` (json, admin-only read, not shown as a field): one entry per scored question, `{ field, points?, correct?: string[], optionPoints?: { value, points }[] }`. Kept out of the blocks because before Payload 3.93 anonymous REST filters can probe protected fields inside blocks. Versions are readable only by admin users by default, and sorting by `answerKeys`, `outcomes` or `emails` is refused.

### Field blocks
- Official: `checkbox`, `country`, `date`, `email`, `message`, `number`, `payment`, `radio`, `select`, `state`, `text`, `textarea`.
- New: `multiSelect` (several options), `scale` (`min`, `max`, `minLabel`, `maxLabel`; integers, default 1 to 5, at most 20 steps apart), `step` (`title`, `description`; starts a new step).
- All are available for every form type. Fields before the first `step` form the first step.
- Editors see only content settings. These stay in the schema, so stored data and the official plugin's data keep working, but are hidden in the admin (`admin.hidden`): `width`, `defaultValue` (every block, `checkbox` too), `placeholder`, and `emailFrom` on emails. Block names (the "Untitled" header input) are turned off. A developer sets hidden values through the API or a `fields` override.
- `label` is required when the block has no `name` (`Enter a label.`).
- `name` and option `value` are generated, never typed. Rule shared by the admin and the server: Unicode NFKD, drop combining marks, lowercase, every run of characters outside `a-z0-9` becomes `_`, trim `_`, at most 50 characters; empty becomes `field` (or `option`). A name already used by an earlier field gets `_2`, `_3`, ...; an option value already used in the same field likewise.
  - Admin: while a block or option has no saved value, its name or value follows its label as the editor types. Once saved, it never changes when the label changes. A later block or option that repeats an earlier name or value (for example after duplicating) gets a new one at once. The name shows read-only under the label with the email token, e.g. `Name: capital_of_france. Use {{capital_of_france}} in emails.` Option values are not shown.
  - Server: a `beforeValidate` hook on `forms` fills any empty `name` or option `value` from the label by the same rule, so API and Local API creates work without them. It never changes a value that is set.
- Every block, custom ones too, gets `showIf` (array of `{ field, operator, value }`) and `showIfMatch` (`all` default, or `any`). Operators: `equals`, `notEquals`, `contains`, `greaterThan`, `lessThan`, `isAnswered`, `isNotAnswered`. A condition can only use an earlier field. A hidden field and an unchecked checkbox count as not answered. A hidden step hides its fields. `equals` on a `multiSelect` means exactly that one option; `contains` means it is among the chosen ones. `greaterThan` and `lessThan` compare numbers only.

### Saving a form
- Field names are unique. Option values are unique within a field.
- A quiz needs at least one question with a correct answer; `radio` and `select` have at most one.
- These checks run in field validation, so errors show beside the field. Drafts skip them.

### Creating a submission
1. Every answer is checked against the form: name exists, no duplicates, required visible fields answered, value fits the type (email, number, ISO date, boolean, allowed option or options, scale range). A required checkbox must be true. `payment` answers are not checked for `required`.
2. Answers to hidden fields are dropped. Values are stored as strings; `multiSelect` as a JSON array string, and accepts an array or that string.
3. Score is worked out on the server and stored in `result` (admin-only, never taken from the client): `score`, `maxScore`, `percentage`, `passed`, `outcome` (`title`, `description`, copied at that moment).
   - Quiz: `radio`, `select` and `multiSelect` questions with a correct answer give their points (default 1) or 0. `multiSelect` must match exactly. `passed` is null without a pass mark.
   - Assessment: the points of the chosen options, plus the chosen number of each `scale`. The maximum is the best option of each single choice, all positive options of each `multiSelect` and the top of each `scale`.
   - `percentage` is rounded to 2 decimals and kept between 0 and 100.
   - Hidden questions count neither in the score nor in the maximum.
4. `handlePayment` runs, the submission is saved, then emails are sent. A failed email is logged and does not fail the submission.
5. The create response carries `result` as the form allows: absent for `none`; score fields and outcome (with its description) for `score`; also `review: [{ field, correct, correctValues }]` for `answers`. `review` is in REST and Local API responses, not GraphQL.

Updates are not re-checked or re-scored; they are off by default, as in the official plugin.

The public cannot set `payment.status` or `payment.amount`; `handlePayment` can. Submissions cannot be duplicated, because that would charge and email again.

### Emails
Official tokens (`{{field}}`, `{{*}}`, `{{*:table}}`, `{{formSubmissionID}}`) plus `{{result.score}}`, `{{result.maxScore}}`, `{{result.percentage}}`, `{{result.passed}}`, `{{result.outcome}}`. Lexical and Slate messages both work. Values in address fields lose commas, semicolons, quotes, angle brackets and line breaks, so an answer can add at most one address.

### Frontend hook
`useFormSession({ form, apiRoute = '/api', submissionsSlug = 'form-submissions', initialValues })` returns `steps`, `step`, `stepIndex`, `isFirstStep`, `isLastStep`, `visibleFields`, `values`, `errors`, `setValue`, `next`, `back`, `submit`, `status` (`idle`, `submitting`, `submitted`, `failed`) and `submission`. It uses the same condition and validation code as the server, maps server errors to fields and moves to the first step with an error. No markup, no styles. Needs no Payload import in the browser.

`getFieldProps(block)` on the session returns what a developer needs to render one visible block with their own markup:
- `kind`: `text` (`text`, `email`, `number`, `date`, `country`, `state`), `textarea`, `choice` (`radio`, `select`, `scale`), `choices` (`multiSelect`), `checkbox`, `message`, `custom` (any other block with a `name`). So a frontend designs at most these 7 shapes; `blockType` is still on `block` for those who want more.
- `block`, `name`, `label` (label, else name), `required`, `value`, `error`, `description`.
- `labelProps` (`id`, `htmlFor`), `errorProps` (`id`), `descriptionProps` (`id`), only meaningful when the part is shown.
- `inputProps`: native attributes and handlers for one control: `id`, `name`, `type` (`email`, `number`, `date`, `text`, `checkbox`), `required`, `aria-invalid`, `aria-describedby` (description and error ids when present), `value` or `checked`, and `onChange` that reads the DOM event and calls `setValue`. For `choice` it fits a `<select>`; for `choices` and `choice` used as a group, put `groupProps` (`role="group"` or `radiogroup`, `aria-labelledby`, `aria-describedby`, `aria-invalid`) on the wrapper.
- `options` for `choice` and `choices`: `{ label, value, selected, inputProps }`, where `inputProps` fits a radio (`choice`) or checkbox (`choices`). For `scale` they are the whole numbers from `min` to `max`; `minLabel` and `maxLabel` are read from the `scale` block.
- Every kind returns the same `FieldProps` shape; for `message` only `kind`, `block` and `label` mean anything, and rendering rich text is the developer's. A non-`message` block without a `name` returns `null`.
- Ids are unique per hook instance. The plugin ships no components and no styles.

Type `FieldRenderers<TBlock, TResult>` from `/react`: an object with one renderer per `blockType` in `TBlock`, `step` excluded. Used as `satisfies FieldRenderers<NonNullable<Form['fields']>[number], ReactNode>` with the project's generated `Form`, enabling a block in `fields` without a renderer fails the build.

### `disabled: true`
Collections, fields, admin components and the Results tab stay registered. New submissions are refused; no scoring, payment or email.

## 4. Error messages
Config, thrown at startup, all prefixed `[@dsfiguer/payload-forms] `:
- `options: must be an object. Pass formsPlugin({ ... }) or formsPlugin().`
- `<key>: unknown option. Remove it.` With a close match: `<key>: unknown option. Did you mean "<match>"?`
- `uploadCollections: file uploads are not supported. Remove it.`
- `formTypes: must be a non-empty array. Use "form", "survey", "quiz" or "assessment".`
- `formTypes: unknown type "<value>". Use "form", "survey", "quiz" or "assessment".`
- `formTypes: "<value>" is listed twice. Remove one.`
- `fields: must be an object. Pass { <field>: true | false | overrides }.`
- `fields.upload: file uploads are not supported. Remove it.`
- `fields.<key>: must be true, false or an object. Got <type>.` (built-in key)
- `fields.<key>: unknown field. Use a built-in field name, or pass a block with slug and fields.`
- `formOverrides: must be an object. Pass collection options.` Same for `formSubmissionOverrides`.
- `formOverrides.fields: must be a function. Pass ({ defaultFields }) => [...defaultFields].` Same for `formSubmissionOverrides`.
- `formSubmissionOverrides.slug: is the same as the forms slug "<slug>". Use another slug.`
- `formOverrides.slug: a collection with slug "<slug>" already exists. Use another slug, or remove the other plugin.` Same for `formSubmissionOverrides`.
- `<option>: must be a function. Got <type>.` for `beforeEmail` and `handlePayment`.
- `formOverrides.slug: must be a non-empty string. Got <type>.` Same for `formSubmissionOverrides`.
- `defaultToEmail: must be a non-empty string. Pass an email address.`
- `redirectRelationships: must be an array of collection slugs. Got <type>.`
- `redirectRelationships: no collection with slug "<slug>". Use one of: <slugs>.`
- `disabled: must be true or false. Got <type>.`

Submission, HTTP 400 `ValidationError`, `path` is the field name:
- `This field is required.` / `Enter a valid email address.` / `Enter a number.` / `Enter text.` / `Enter a valid date.` / `Must be true or false.` / `Choose one of the options.` / `Choose a whole number from <min> to <max>.` / `This answer is too long.` (over 100,000 characters) / `This form has no field with this name.` / `This field was answered more than once.`
- `Cannot create this submission because this form does not exist.` (`path` is `form`)
- Malformed `submissionData`, or more entries than the form has fields: `This form has no field with this name.` (`path` is `submissionData`)

Submission when disabled, HTTP 503: `Forms are not accepting submissions.`

Form editing:
- `Enter a label.` / `Another field already uses this name.` / `Another option already uses this value.` / `Pick a field that comes before this one.` / `Mark a correct answer on at least one question.` / `Mark only one correct answer.` / `Another outcome already starts at this score.` / `Maximum must be greater than minimum, by at most 20.` / `Use whole numbers for the minimum and maximum.`

Sort by a protected field, HTTP 403: `You cannot sort by this field.`

## 5. Payload floor
`>=3.49.0 <4`. Needed APIs exist at 3.49.0: edit-view tab (packages/payload/src/config/types.ts:378-395), collection `afterOperation` (collections/operations/utils.ts:148), `deepMergeWithSourceArrays` (index.ts:1610).

## 6. Schema
Two collections: `HAS_DATABASE` true. Switching from the official plugin adds columns and tables, so SQL projects need a migration.

## 7. Admin UI
`HAS_ADMIN_UI` true. Mock-up: https://claude.ai/artifact/3ij2rU2kWC9Wm4brAVnWMR
- Each field block shows: label, options (labels only), correct answer and points where scored, `Required`, and `Show only if`. Scale adds minimum, maximum and their labels.
- Correct answer and points are edited beside each option and stored in `answerKeys`.
- Condition editor: lists only earlier fields; the value is a dropdown when that field has options.
- Results tab on each form: submissions, average score, passed or outcome counts; per question the count for each option, minimum, average and maximum for `number` and `scale`, and the latest 5 answers for text. Reads with the user's own access, over the latest 10,000 submissions, and says so when there are more.

## 8. Outside services
None. Email goes through the project's Payload email adapter.

## 9. Out of scope
File upload, timers, attempt limits, saving half-finished answers, ready-made frontend components, scoring of free text, ranking and matrix questions, CSV export, admin labels in languages other than English.
