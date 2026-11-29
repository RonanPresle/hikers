import { expect, test } from '@playwright/test'

test('home page lists the 23 trails with length and elevation gain', async ({ page }) => {
  await page.goto('/')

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
})
