import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { resolveE2eCredentials } from './config.ts'

export type SignedIn = {
  email: string
  /** The hosted sign-in page's origin, where signing out lands. */
  cognitoOrigin: string
  /** The `Bearer …` header the app sent to the API, to call it directly (for example to clean up). */
  authHeader: string
}

/** Signs the e2e account in through the Cognito hosted UI, from `/`, and waits for the signed-in header. */
export const signIn = async (page: Page, request: APIRequestContext): Promise<SignedIn> => {
  const { email, password } = resolveE2eCredentials(process.env)

  const configResponse = await request.get('/auth-config.json')
  expect(configResponse.status()).toBe(200)
  const config: unknown = await configResponse.json()
  const rawDomain = typeof config === 'object' && config !== null && 'domain' in config ? config.domain : undefined
  expect(typeof rawDomain, 'Expected a domain in /auth-config.json').toBe('string')
  const domain = String(rawDomain).replace(/^https:\/\//i, '').replace(/\/+$/, '')
  const cognitoOrigin = `https://${domain}`

  const firstApiRequest = page.waitForRequest((req) => new URL(req.url()).pathname.startsWith('/api/'))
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

  const signOutButton = page.getByRole('banner').getByRole('button', { name: `${email} · Se déconnecter` })
  await expect(signOutButton).toHaveText(email.charAt(0).toUpperCase())
  const authHeader = (await firstApiRequest).headers()['authorization'] ?? ''
  expect(authHeader, 'Expected Bearer Authorization header from API request').toMatch(/^Bearer .+/)
  return { email, cognitoOrigin, authHeader }
}
