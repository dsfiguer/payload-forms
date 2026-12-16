import config from '@payload-config'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'

const FormsPage = async () => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'forms',
    depth: 0,
    limit: 100,
    overrideAccess: false,
    pagination: false,
    sort: 'title',
  })

  return (
    <>
      <h1>Forms</h1>
      {docs.length === 0 ? (
        <p>There are no forms yet.</p>
      ) : (
        <ul>
          {docs.map((doc) => (
            <li key={doc.id}>
              <a href={`/forms/${doc.id}`}>{doc.title}</a> ({doc.formType ?? 'form'})
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default FormsPage
