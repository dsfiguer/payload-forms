import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

import { devUser } from './helpers/credentials.js'

const slot = process.env.PPW_SLOT ?? '0'

const richText = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          { type: 'text', detail: 0, format: 0, mode: 'normal', style: '', text: 'Thanks', version: 1 },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
  },
}

const login = async (page: Page): Promise<void> => {
  await page.goto('/admin/login')
  await page.locator('#field-email').fill(devUser.email)
  await page.locator('#field-password').fill(devUser.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await page.waitForURL(/\/admin(\/)?$/)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const createForm = async (page: Page, title: string, fields: unknown[]): Promise<string> => {
  const response = await page.request.post('/api/forms', {
    data: {
      confirmationMessage: richText,
      confirmationType: 'message',
      fields,
      formType: 'form',
      title: `${title} s${slot} ${Date.now()}`,
    },
  })
  expect(response.ok()).toBe(true)
  const body: unknown = await response.json()
  const doc = isRecord(body) ? body.doc : undefined
  const id = isRecord(doc) ? doc.id : undefined
  if (typeof id !== 'string' && typeof id !== 'number') {
    throw new Error('Create response has no document id')
  }
  return String(id)
}

const openForm = async (page: Page, id: string): Promise<void> => {
  await page.goto(`/admin/collections/forms/${id}`)
  await expect(page.locator('#field-fields__0__label')).toBeVisible()
}

const savedNames = async (page: Page, id: string): Promise<string[]> => {
  const response = await page.request.get(`/api/forms/${id}?depth=0`)
  const body: unknown = await response.json()
  const rows = isRecord(body) && Array.isArray(body.fields) ? body.fields : []
  return rows.map((row: unknown) =>
    isRecord(row) && typeof row.name === 'string' ? row.name : '',
  )
}

test.beforeEach(async ({ page }) => {
  await login(page)
})

const row = (page: Page, index: number) => page.locator(`#fields-row-${index}`)

const nameShown = (page: Page, index: number) => row(page, index).locator('code').first()

const openRowMenu = async (page: Page, index: number, action: string): Promise<void> => {
  await row(page, index).locator('.array-actions__button').first().click()
  await page.getByRole('button', { name: action, exact: true }).first().click()
}

const pickBlock = async (page: Page, label: string): Promise<void> => {
  await page
    .locator('.drawer__content')
    .getByRole('button', { name: label, exact: true })
    .first()
    .click()
}

const save = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('successfully', { exact: false }).first()).toBeVisible()
}

test.describe('generated names in the admin', () => {
  test('typing a label in a new question never renames a saved question that comes later', async ({
    page,
  }) => {
    const id = await createForm(page, 'Later', [
      { blockType: 'text', label: 'Intro' },
      { blockType: 'text', label: 'Colour' },
    ])
    await openForm(page, id)
    await expect(nameShown(page, 1)).toHaveText('colour')

    await openRowMenu(page, 0, 'Add Below')
    await pickBlock(page, 'Text')
    await page.locator('#field-fields__1__label').fill('Colour')
    await expect(nameShown(page, 1)).toHaveText('colour_2')
    await expect(nameShown(page, 2)).toHaveText('colour')

    await save(page)
    expect(await savedNames(page, id)).toEqual(['intro', 'colour_2', 'colour'])
  })

  test("a new question's name follows its label until saved, then stays when the label changes", async ({
    page,
  }) => {
    const id = await createForm(page, 'Follow', [{ blockType: 'text', label: 'First' }])
    await openForm(page, id)
    await page.getByRole('button', { name: 'Add Field' }).click()
    await pickBlock(page, 'Text')

    const label = page.locator('#field-fields__1__label')
    await label.fill('Favourite')
    await expect(nameShown(page, 1)).toHaveText('favourite')
    await label.fill('Favourite Colour')
    await expect(nameShown(page, 1)).toHaveText('favourite_colour')

    await save(page)
    expect(await savedNames(page, id)).toEqual(['first', 'favourite_colour'])

    await label.fill('Something else')
    await expect(nameShown(page, 1)).toHaveText('favourite_colour')
    await save(page)
    expect(await savedNames(page, id)).toEqual(['first', 'favourite_colour'])
  })

  test('a duplicated question gets a new unique name at once', async ({ page }) => {
    const id = await createForm(page, 'Duplicate', [{ blockType: 'text', label: 'Colour' }])
    await openForm(page, id)
    await openRowMenu(page, 0, 'Duplicate')
    await expect(row(page, 1)).toBeVisible()
    await expect(nameShown(page, 0)).toHaveText('colour')
    await expect(nameShown(page, 1)).toHaveText('colour_2')
  })
})

test.describe('settings of a block in the admin', () => {
  test('a radio block in the admin shows no width, default value, placeholder or block name inputs', async ({
    page,
  }) => {
    const id = await createForm(page, 'Radio', [
      { blockType: 'radio', label: 'Pick', options: [{ label: 'One' }] },
    ])
    await openForm(page, id)
    await expect(page.locator('#field-fields__0__options__0__label')).toBeVisible()
    for (const hidden of ['width', 'defaultValue', 'placeholder', 'blockName']) {
      await expect(page.locator(`#field-fields__0__${hidden}`)).not.toBeVisible()
    }
    await expect(row(page, 0).getByText('Default Value')).toHaveCount(0)
    await expect(row(page, 0).getByText('Field Width')).toHaveCount(0)
    await expect(row(page, 0).getByText('Block Name')).toHaveCount(0)
    await expect(row(page, 0).getByText('Placeholder')).toHaveCount(0)
  })
})
