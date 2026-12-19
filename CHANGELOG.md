# Changelog

## 0.1.0 - 2026-12-18

### Features

- `forms` and `form-submissions` collections that use the official form builder's field names and block slugs, so its data keeps working.
- Form types: form, survey, quiz with a pass mark, and assessment with outcomes by score. `formTypes` limits the types an editor can pick.
- Field blocks from the official plugin, plus `multiSelect`, `scale` and `step` for multi-step forms.
- Conditions on every block (`Show only if`) that can use any earlier field.
- Answers are checked against the form on the server. Quiz and assessment scores are worked out on the server and stored in `result`.
- Correct answers and points are edited beside each option and kept out of the public form.
- A Results tab on each form with submission counts, average score and per-question answers.
- Email tokens for results: `{{result.score}}`, `{{result.maxScore}}`, `{{result.percentage}}`, `{{result.passed}}` and `{{result.outcome}}`.
- Editors set only content. Field names and option values come from labels and do not change once saved.
- `useFormSession` from `@dsfiguer/payload-forms/react` runs steps, conditions, validation and submit in the browser. `getFieldProps` and the `FieldRenderers` type let you render each field with your own markup.
- By default only admin users manage forms and read or delete submissions.
