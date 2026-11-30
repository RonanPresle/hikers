import { expect, test } from '@playwright/test'
import { resolveE2eCredentials } from '../src/config.ts'

test('unauthenticated GET /api/trails returns 401', async ({ request }) => {
  const response = await request.get('/api/trails')
  expect(response.status()).toBe(401)
})

test('authenticated user sees the 23 trails and can sign out', async ({ page, request }) => {
  const { email, password } = resolveE2eCredentials(process.env)

  const configResponse = await request.get('/auth-config.json')
  expect(configResponse.status()).toBe(200)
  const { domain: rawDomain } = (await configResponse.json()) as { domain: string }
  const domain = rawDomain.replace(/^https:\/\//i, '').replace(/\/+$/, '')
  const cognitoOrigin = `https://${domain}`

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

  const table = page.getByRole('table', { name: 'Trails' })
  await expect(table.locator('tbody tr')).toHaveCount(23)

  const toitRow = table
    .locator('tbody tr')
    .filter({ has: page.getByRole('cell', { name: 'Le Toit-des-Laurentides', exact: true }) })
  await expect(toitRow.getByRole('cell')).toHaveText([
    'Le Toit-des-Laurentides',
    '14.6 km',
    '960 m',
  ])

  const malardRow = table
    .locator('tbody tr')
    .filter({ has: page.getByRole('cell', { name: 'Le Malard', exact: true }) })
  await expect(malardRow.getByRole('cell')).toHaveText(['Le Malard', '17.6 km', ''])

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL((url) => url.origin === cognitoOrigin)
})
