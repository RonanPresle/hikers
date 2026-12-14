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

// The e2e account is shared: every claim and unlink step stays in this one test, which puts the account's link back as it found it.
test('an Editor claims a Hiker with « C\'est moi », who then leads the regular Hikers as theirs, then unlinks it with « Délier »', async ({ page, request }) => {
  const { email, authHeader } = await signIn(page, request)
  const headers = { Authorization: authHeader }
  const mineResponse = await request.get('/api/me/hiker', { headers })
  expect(mineResponse.status()).toBe(200)
  const original = (await mineResponse.json()) as { id: string; name: string } | null
  const name = `E2E Hiker ${randomUUID().slice(0, 8)}`
  const createResponse = await request.post('/api/hikers', { headers, data: { name } })
  expect(createResponse.status()).toBe(201)
  const { id } = (await createResponse.json()) as { id: string }

  try {
    await page.getByRole('banner').getByRole('navigation', { name: 'Principale' }).getByRole('link', { name: 'Randonneurs' }).click()
    const regulars = page.getByRole('region', { name: 'Habituels' })
    const row = regulars.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
    const claimButton = row.getByRole('button', { name: "C'est moi" })
    await expect(claimButton).toHaveAttribute('title', original
      ? `Lier à ton profil (${email}). ${original.name} ne sera plus lié à ton profil.`
      : `Lier à ton profil (${email})`)
    const [claimResponse] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === `/api/hikers/${id}/claim` && res.request().method() === 'POST'),
      claimButton.click(),
    ])
    expect(claimResponse.status()).toBe(200)
    await expect(row).toContainText(`C'est toi · ${email}`)
    await expect(claimButton).toHaveCount(0)
    await expect(regulars.getByRole('listitem').first().getByRole('heading', { level: 3 })).toHaveText(name)
    await expect(page.getByText("n'est lié à aucun randonneur")).toHaveCount(0)
    const claimed = await request.get('/api/me/hiker', { headers })
    expect(((await claimed.json()) as { id: string } | null)?.id).toBe(id)

    await row.getByRole('button', { name: 'Délier' }).click()
    const dialog = page.getByRole('dialog', { name: `Délier ${name} ?` })
    await expect(dialog).toContainText(`Tu ne seras plus associé à ${name}. Ses sorties et ses notes restent sur sa fiche.`)
    const [unlinkResponse] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === `/api/hikers/${id}/claim` && res.request().method() === 'DELETE'),
      dialog.getByRole('button', { name: 'Délier' }).click(),
    ])
    expect(unlinkResponse.status()).toBe(200)
    await expect(dialog).toBeHidden()
    await expect(row).toContainText('Aucun profil lié')
    await expect(claimButton).toBeVisible()
    await expect(page.getByText("n'est lié à aucun randonneur")).toBeVisible()
    expect(await (await request.get('/api/me/hiker', { headers })).json()).toBeNull()
    // Both are free again: the account claims the same Hiker once more.
    expect((await request.post(`/api/hikers/${encodeURIComponent(id)}/claim`, { headers })).status()).toBe(200)
  } finally {
    // Moving the link back first; otherwise removing the claimed Hiker frees the account, as it was.
    if (original) await request.post(`/api/hikers/${encodeURIComponent(original.id)}/claim`, { headers })
    await request.delete(`/api/hikers/${encodeURIComponent(id)}`, { headers })
  }
})
