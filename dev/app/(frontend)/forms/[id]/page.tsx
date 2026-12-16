import config from '@payload-config'
import { notFound } from 'next/navigation.js'
import { getPayload } from 'payload'

import { FormView } from './FormView.js'

export const dynamic = 'force-dynamic'

const FormPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const payload = await getPayload({ config })

  const form = await payload
    .findByID({ id, collection: 'forms', depth: 0, overrideAccess: false })
    .catch(() => null)
  if (!form) {
    notFound()
  }

  return (
    <FormView
      confirmationMessage={form.confirmationMessage}
      confirmationType={form.confirmationType ?? 'message'}
      form={{ id: form.id, fields: form.fields ?? [] }}
      redirectUrl={form.redirect?.url ?? undefined}
      submitButtonLabel={form.submitButtonLabel ?? undefined}
      title={form.title}
    />
  )
}

export default FormPage
