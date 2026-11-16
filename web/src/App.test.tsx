import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'
import type { Trail } from './types/trail.ts'

const apiTrails: Trail[] = [
  { name: 'Mont Royal Loop', lengthKm: 5.2, elevationGainM: 180 },
  { name: 'Lachine Canal Path', lengthKm: 13.5, elevationGainM: null },
]

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockResolvedValue({ json: () => Promise.resolve(apiTrails) })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

test('renders the Hikers heading', async () => {
  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Hikers' }),
  ).toBeInTheDocument()
})

test('fetches the trails from /api/trails', () => {
  render(<App />)

  expect(fetchMock).toHaveBeenCalledWith('/api/trails')
})

test('renders every trail from the api response in the table', async () => {
  const { container } = render(<App />)

  const table = within(container).getByRole('table')
  for (const trail of apiTrails) {
    expect(
      await within(table).findByRole('cell', { name: trail.name }),
    ).toBeInTheDocument()
  }
})
