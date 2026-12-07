import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { resolveE2eCredentials } from '../src/config.ts'

test('unauthenticated API endpoints return 401', async ({ request }) => {
  const endpoints: Array<[string, string]> = [
    ['GET', '/api/trails'],
    ['GET', '/api/trails/nonexistent'],
    ['POST', '/api/trails'],
    ['PUT', '/api/trails/nonexistent'],
    ['DELETE', '/api/trails/nonexistent'],
    ['GET', '/api/parks'],
    ['POST', '/api/parks'],
    ['PUT', '/api/parks/nonexistent'],
    ['DELETE', '/api/parks/nonexistent'],
  ]

  for (const [method, url] of endpoints) {
    const response = await request.fetch(url, { method })
    expect(response.status(), `${method} ${url}`).toBe(401)
  }
})

test('authenticated editor can manage parks and trails and sign out', async ({
  page,
  request,
}) => {
  const { email, password } = resolveE2eCredentials(process.env)

  const configResponse = await request.get('/auth-config.json')
  expect(configResponse.status()).toBe(200)
  const { domain: rawDomain } = (await configResponse.json()) as { domain: string }
  const domain = rawDomain.replace(/^https:\/\//i, '').replace(/\/+$/, '')
  const cognitoOrigin = `https://${domain}`

  let authHeader = ''
  page.on('request', (req) => {
    const { pathname } = new URL(req.url())
    if (pathname === '/api/trails' || pathname === '/api/parks') {
      const authorization = req.headers()['authorization']
      if (authorization?.startsWith('Bearer ')) authHeader = authorization
    }
  })

  await page.goto('/')
  await expect(page).toHaveURL((url) => url.origin === cognitoOrigin)

  const usernameInput = page
    .locator('input[name="username"]:visible')
    .or(page.getByRole('textbox', { name: /email|username/i }))
    .first()
  await usernameInput.fill(email)

  const passwordInput = page.locator('input[type="password"]:visible').first()
  const submitButton = page.locator('button[type="submit"]:visible').first()
  if (!(await passwordInput.isVisible())) {
    await submitButton.click()
    await expect(passwordInput).toBeVisible()
  }
  await passwordInput.fill(password)
  await submitButton.click()

  const banner = page.getByRole('banner')
  const signOutButton = banner.getByRole('button', { name: `${email} · Sign out` })
  await expect(signOutButton).toHaveText(email.charAt(0).toUpperCase())
  await expect(banner.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Catalogue' })).toBeVisible()
  const addTrailButton = page.getByRole('button', { name: 'Add trail' })
  await expect(addTrailButton).toBeVisible()
  expect(authHeader, 'Expected Bearer Authorization header from API request').toMatch(/^Bearer .+/)

  const catalogueTabs = page.getByRole('radiogroup', { name: 'Catalogue' })
  // The tab radios are visually hidden by the design system: click their labels, as people do.
  const openTab = (name: 'Trails' | 'Parks') =>
    catalogueTabs.locator('label').filter({ hasText: new RegExp(`^${name} \\(`) }).click()
  const addParkButton = page.getByRole('button', { name: 'Add park' })
  const parksTable = page.getByRole('table', { name: 'Parks' })
  const parkRow = (name: string) =>
    parksTable
      .locator('tbody tr')
      .filter({ has: page.getByRole('cell', { name, exact: true }) })

  const trailsTable = page.getByRole('table', { name: 'Trails' })
  const trailRow = (name: string) =>
    trailsTable
      .locator('tbody tr')
      .filter({ has: page.getByRole('cell', { name, exact: true }) })

  const form = page.locator('form')
  const confirmDialog = page.getByRole('dialog', { name: 'Confirm deletion' })

  const suffix = randomUUID().slice(0, 8)
  const initialParkName = `E2E Park ${suffix}`
  const updatedParkName = `E2E Park Updated ${suffix}`
  const initialTrailName = `E2E Trail ${suffix}`
  const updatedTrailName = `E2E Trail Updated ${suffix}`
  let createdParkId: string | null = null
  let createdTrailId: string | null = null

  try {
    await openTab('Parks')
    await expect(addParkButton).toBeVisible()

    await addParkButton.click()
    await form.getByLabel('Name').fill(initialParkName)
    const [createParkResponse] = await Promise.all([
      page.waitForResponse(
        (res) => new URL(res.url()).pathname === '/api/parks' && res.request().method() === 'POST',
      ),
      form.getByRole('button', { name: 'Save' }).click(),
    ])
    expect(createParkResponse.status()).toBe(201)
    const createdPark = (await createParkResponse.json()) as { id: string }
    const parkId = createdPark.id
    createdParkId = parkId
    await expect(parkRow(initialParkName)).toBeVisible()

    await addParkButton.click()
    await form.getByLabel('Name').fill(initialParkName)
    const [duplicateParkResponse] = await Promise.all([
      page.waitForResponse(
        (res) => new URL(res.url()).pathname === '/api/parks' && res.request().method() === 'POST',
      ),
      form.getByRole('button', { name: 'Save' }).click(),
    ])
    expect(duplicateParkResponse.status()).toBe(409)
    await expect(form.getByRole('alert')).toContainText('A park with this name already exists')
    await form.getByRole('button', { name: 'Cancel' }).click()

    await parkRow(initialParkName).getByRole('button', { name: 'Edit' }).click()
    await form.getByLabel('Name').fill(updatedParkName)
    const [updateParkResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === `/api/parks/${encodeURIComponent(parkId)}` &&
          res.request().method() === 'PUT',
      ),
      form.getByRole('button', { name: 'Save' }).click(),
    ])
    expect(updateParkResponse.status()).toBe(200)
    await expect(parkRow(updatedParkName)).toBeVisible()
    await expect(parkRow(initialParkName)).toHaveCount(0)

    await openTab('Trails')
    await expect(addTrailButton).toBeVisible()

    await addTrailButton.click()
    await form.getByLabel('Name').fill(initialTrailName)
    await form.getByLabel('Park').selectOption(parkId)
    await form.getByLabel('Length (km)').fill('8.5')
    await form.getByLabel('Elevation gain (m)').fill('420')

    const [createTrailResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === '/api/trails' && res.request().method() === 'POST',
      ),
      form.getByRole('button', { name: 'Save' }).click(),
    ])
    expect(createTrailResponse.status()).toBe(201)
    const createdTrail = (await createTrailResponse.json()) as { id: string }
    createdTrailId = createdTrail.id

    await expect(trailRow(initialTrailName).getByRole('cell')).toHaveText([
      initialTrailName,
      updatedParkName,
      '8.5 km',
      '420 m',
      /Edit\s*Delete/,
    ])

    const parkFilter = page.locator('#park-filter')
    await parkFilter.selectOption(parkId)
    await expect(trailRow(initialTrailName)).toBeVisible()
    await parkFilter.selectOption('')
    await expect(trailRow(initialTrailName)).toBeVisible()

    const duplicateTrailResponse = await request.post('/api/trails', {
      headers: { Authorization: authHeader },
      data: { name: initialTrailName, parkId, lengthKm: 5, elevationGainM: null },
    })
    expect(duplicateTrailResponse.status()).toBe(409)

    await trailRow(initialTrailName).getByRole('button', { name: 'Edit' }).click()
    await form.getByLabel('Name').fill(updatedTrailName)
    await form.getByLabel('Length (km)').fill('9.2')
    await form.getByRole('button', { name: 'Save' }).click()

    await expect(trailRow(updatedTrailName).getByRole('cell')).toHaveText([
      updatedTrailName,
      updatedParkName,
      '9.2 km',
      '420 m',
      /Edit\s*Delete/,
    ])

    await openTab('Parks')
    await expect(parkRow(updatedParkName)).toBeVisible()
    await parkRow(updatedParkName).getByRole('button', { name: 'Delete' }).click()
    await expect(confirmDialog).toContainText(`Delete "${updatedParkName}"?`)
    const [deleteConflictResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === `/api/parks/${encodeURIComponent(parkId)}` &&
          res.request().method() === 'DELETE',
      ),
      confirmDialog.getByRole('button', { name: 'Confirm delete' }).click(),
    ])
    expect(deleteConflictResponse.status()).toBe(409)
    await expect(page.getByRole('alert')).toContainText('Cannot delete a park that still has trails')
    await expect(parkRow(updatedParkName)).toBeVisible()

    await openTab('Trails')
    await expect(trailRow(updatedTrailName)).toBeVisible()
    await trailRow(updatedTrailName).getByRole('button', { name: 'Delete' }).click()
    await expect(confirmDialog).toContainText(`Delete "${updatedTrailName}"?`)
    await confirmDialog.getByRole('button', { name: 'Confirm delete' }).click()
    await expect(trailRow(updatedTrailName)).toHaveCount(0)
    createdTrailId = null

    await openTab('Parks')
    await expect(parkRow(updatedParkName)).toBeVisible()
    await parkRow(updatedParkName).getByRole('button', { name: 'Delete' }).click()
    await expect(confirmDialog).toContainText(`Delete "${updatedParkName}"?`)
    const [deleteParkResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === `/api/parks/${encodeURIComponent(parkId)}` &&
          res.request().method() === 'DELETE',
      ),
      confirmDialog.getByRole('button', { name: 'Confirm delete' }).click(),
    ])
    expect(deleteParkResponse.status()).toBe(204)
    await expect(parkRow(updatedParkName)).toHaveCount(0)
    createdParkId = null

    await signOutButton.click()
    await expect(page).toHaveURL((url) => url.origin === cognitoOrigin)
  } finally {
    if (createdTrailId) {
      await request.delete(`/api/trails/${encodeURIComponent(createdTrailId)}`, {
        headers: { Authorization: authHeader },
      })
    }
    if (createdParkId) {
      await request.delete(`/api/parks/${encodeURIComponent(createdParkId)}`, {
        headers: { Authorization: authHeader },
      })
    }
  }
})
