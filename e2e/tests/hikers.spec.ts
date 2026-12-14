import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signIn } from '../src/signIn.ts'

test('a signed-in person opens the Randonneurs page from the header', async ({ page, request }) => {
  await signIn(page, request)

  const nav = page.getByRole('banner').getByRole('navigation', { name: 'Principale' })
  const [hikersResponse] = await Promise.all([
    page.waitForResponse((res) => new URL(res.url()).pathname === '/api/hikers' && res.request().method() === 'GET'),
    nav.getByRole('link', { name: 'Randonneurs' }).click(),
  ])
  expect(hikersResponse.status()).toBe(200)
  await expect(page).toHaveURL((url) => url.pathname === '/randonneurs')
  await expect(nav.getByRole('link', { name: 'Randonneurs' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Randonneurs' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Habituels' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Occasionnels' })).toBeVisible()
})

test('an Editor adds a Hiker, who shows up with the regular Hikers', async ({ page, request }) => {
  const { authHeader } = await signIn(page, request)
  const name = `E2E Hiker ${randomUUID().slice(0, 8)}`
  let createdHikerId: string | undefined

  try {
    await page.getByRole('banner').getByRole('navigation', { name: 'Principale' }).getByRole('link', { name: 'Randonneurs' }).click()
    await page.getByRole('button', { name: 'Ajouter un randonneur' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un randonneur' })
    await dialog.getByLabel('Nom').fill(name)
    const [createResponse] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === '/api/hikers' && res.request().method() === 'POST'),
      dialog.getByRole('button', { name: 'Enregistrer' }).click(),
    ])
    expect(createResponse.status()).toBe(201)
    createdHikerId = ((await createResponse.json()) as { id: string }).id
    await expect(dialog).toBeHidden()
    const row = page.getByRole('region', { name: 'Habituels' }).getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
    await expect(row).toContainText('Aucune sortie')
    await expect(row).toContainText('Aucun profil lié')
  } finally {
    if (createdHikerId) {
      await request.delete(`/api/hikers/${encodeURIComponent(createdHikerId)}`, { headers: { Authorization: authHeader } })
    }
  }
})

test('an Editor removes a Hiker after confirming', async ({ page, request }) => {
  const { authHeader } = await signIn(page, request)
  const name = `E2E Hiker ${randomUUID().slice(0, 8)}`
  const createResponse = await request.post('/api/hikers', { headers: { Authorization: authHeader }, data: { name } })
  expect(createResponse.status()).toBe(201)
  const { id } = (await createResponse.json()) as { id: string }

  try {
    await page.getByRole('banner').getByRole('navigation', { name: 'Principale' }).getByRole('link', { name: 'Randonneurs' }).click()
    const row = page.getByRole('region', { name: 'Habituels' }).getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
    await row.getByRole('button', { name: 'Supprimer' }).click()
    const dialog = page.getByRole('dialog', { name: `Supprimer « ${name} » ?` })
    const [deleteResponse] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === `/api/hikers/${id}` && res.request().method() === 'DELETE'),
      dialog.getByRole('button', { name: 'Supprimer' }).click(),
    ])
    expect(deleteResponse.status()).toBe(204)
    await expect(dialog).toBeHidden()
    await expect(row).toHaveCount(0)
  } finally {
    // Already gone (404) when the test passed.
    await request.delete(`/api/hikers/${encodeURIComponent(id)}`, { headers: { Authorization: authHeader } })
  }
})

test('an Editor renames a Hiker', async ({ page, request }) => {
  const { authHeader } = await signIn(page, request)
  const suffix = randomUUID().slice(0, 8)
  const name = `E2E Hiker ${suffix}`
  const newName = `E2E Renamed ${suffix}`
  const createResponse = await request.post('/api/hikers', { headers: { Authorization: authHeader }, data: { name } })
  expect(createResponse.status()).toBe(201)
  const { id } = (await createResponse.json()) as { id: string }

  try {
    await page.getByRole('banner').getByRole('navigation', { name: 'Principale' }).getByRole('link', { name: 'Randonneurs' }).click()
    const rowNamed = (hikerName: string) => page.getByRole('region', { name: 'Habituels' }).getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 3, name: hikerName, exact: true }) })
    await rowNamed(name).getByRole('button', { name: 'Modifier' }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier le randonneur' })
    await expect(dialog.getByLabel('Nom')).toHaveValue(name)
    await dialog.getByLabel('Nom').fill(newName)
    const [renameResponse] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === `/api/hikers/${id}` && res.request().method() === 'PUT'),
      dialog.getByRole('button', { name: 'Enregistrer' }).click(),
    ])
    expect(renameResponse.status()).toBe(200)
    await expect(dialog).toBeHidden()
    await expect(rowNamed(newName)).toHaveCount(1)
    await expect(rowNamed(name)).toHaveCount(0)
  } finally {
    await request.delete(`/api/hikers/${encodeURIComponent(id)}`, { headers: { Authorization: authHeader } })
  }
})

test('an Editor marks a Hiker occasional, then regular again', async ({ page, request }) => {
  const { authHeader } = await signIn(page, request)
  const name = `E2E Hiker ${randomUUID().slice(0, 8)}`
  const createResponse = await request.post('/api/hikers', { headers: { Authorization: authHeader }, data: { name } })
  expect(createResponse.status()).toBe(201)
  const { id } = (await createResponse.json()) as { id: string }

  try {
    await page.getByRole('banner').getByRole('navigation', { name: 'Principale' }).getByRole('link', { name: 'Randonneurs' }).click()
    const rowIn = (group: string) => page.getByRole('region', { name: group }).getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
    const toggle = async (label: string, occasional: boolean) => {
      const [response] = await Promise.all([
        page.waitForResponse((res) => new URL(res.url()).pathname === `/api/hikers/${id}/occasional` && res.request().method() === 'PUT'),
        rowIn(occasional ? 'Habituels' : 'Occasionnels').getByRole('button', { name: label }).click(),
      ])
      expect(response.status()).toBe(200)
    }
    await toggle('Rendre occasionnel', true)
    await expect(rowIn('Occasionnels')).toHaveCount(1)
    await expect(rowIn('Habituels')).toHaveCount(0)
    await toggle('Rendre habituel', false)
    await expect(rowIn('Habituels')).toHaveCount(1)
    await expect(rowIn('Occasionnels')).toHaveCount(0)
  } finally {
    await request.delete(`/api/hikers/${encodeURIComponent(id)}`, { headers: { Authorization: authHeader } })
  }
})
