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
