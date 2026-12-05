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

test('authenticated editor can create, filter, edit, and delete a trail and sign out', async ({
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

  await expect(page.getByRole('banner')).toContainText(email)
  const addTrailButton = page.getByRole('button', { name: 'Add trail' })
  await expect(addTrailButton).toBeVisible()
  expect(authHeader, 'Expected Bearer Authorization header from API request').toMatch(/^Bearer .+/)

  const parksResponse = await request.get('/api/parks', {
    headers: { Authorization: authHeader },
  })
  expect(parksResponse.status()).toBe(200)
  const parks = (await parksResponse.json()) as Array<{ id: string; name: string }>
  expect(
    parks.length,
    'At least one park must exist in the DynamoDB table before running E2E tests',
  ).toBeGreaterThan(0)
  const park = parks[0]

  const suffix = randomUUID().slice(0, 8)
  const initialName = `E2E Trail ${suffix}`
  const updatedName = `E2E Trail Updated ${suffix}`
  let createdTrailId: string | null = null

  const table = page.getByRole('table', { name: 'Trails' })
  const trailRow = (name: string) =>
    table
      .locator('tbody tr')
      .filter({ has: page.getByRole('cell', { name, exact: true }) })

  try {
    await addTrailButton.click()
    const form = page.locator('form')
    await form.getByLabel('Name').fill(initialName)
    await form.getByLabel('Park').selectOption(park.id)
    await form.getByLabel('Length (km)').fill('8.5')
    await form.getByLabel('Elevation gain (m)').fill('420')

    const [createResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === '/api/trails' && res.request().method() === 'POST',
      ),
      form.getByRole('button', { name: 'Save' }).click(),
    ])
    expect(createResponse.status()).toBe(201)
    const created = (await createResponse.json()) as { id: string }
    createdTrailId = created.id

    await expect(trailRow(initialName).getByRole('cell')).toHaveText([
      initialName,
      park.name,
      '8.5 km',
      '420 m',
      /Edit\s*Delete/,
    ])

    const parkFilter = page.locator('#park-filter')
    await parkFilter.selectOption(park.id)
    await expect(trailRow(initialName)).toBeVisible()
    await parkFilter.selectOption('')
    await expect(trailRow(initialName)).toBeVisible()

    const duplicateResponse = await request.post('/api/trails', {
      headers: { Authorization: authHeader },
      data: { name: initialName, parkId: park.id, lengthKm: 5, elevationGainM: null },
    })
    expect(duplicateResponse.status()).toBe(409)

    await trailRow(initialName).getByRole('button', { name: 'Edit' }).click()
    await form.getByLabel('Name').fill(updatedName)
    await form.getByLabel('Length (km)').fill('9.2')
    await form.getByRole('button', { name: 'Save' }).click()

    await expect(trailRow(updatedName).getByRole('cell')).toHaveText([
      updatedName,
      park.name,
      '9.2 km',
      '420 m',
      /Edit\s*Delete/,
    ])

    await trailRow(updatedName).getByRole('button', { name: 'Delete' }).click()
    const confirmDialog = page.getByRole('dialog', { name: 'Confirm deletion' })
    await expect(confirmDialog).toContainText(`Delete "${updatedName}"?`)
    await confirmDialog.getByRole('button', { name: 'Confirm delete' }).click()
    await expect(trailRow(updatedName)).toHaveCount(0)
    createdTrailId = null

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL((url) => url.origin === cognitoOrigin)
  } finally {
    if (createdTrailId) {
      await request.delete(`/api/trails/${encodeURIComponent(createdTrailId)}`, {
        headers: { Authorization: authHeader },
      })
    }
  }
})
