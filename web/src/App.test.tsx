import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn(),
}))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'
import type { Trail } from './types/trail.ts'

const apiTrails: Trail[] = [
  { name: 'Mont Royal Loop', lengthKm: 5.2, elevationGainM: 180 },
  { name: 'Lachine Canal Path', lengthKm: 13.5, elevationGainM: null },
]

const fetchMock = vi.fn()

beforeEach(() => {
  authMocks.initAuth.mockResolvedValue({})
  authMocks.fetchAuthSession.mockResolvedValue({ tokens: { accessToken: {}, idToken: { payload: { email: 'hiker@example.com' } } } })
  fetchMock.mockResolvedValue({ json: () => Promise.resolve(apiTrails) })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('renders the Hikers heading', async () => {
  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Hikers' }),
  ).toBeInTheDocument()
})

test('fetches the trails from /api/trails', async () => {
  render(<App />)

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/trails'))
})

test('renders every trail from the api response in the table', async () => {
  const { container } = render(<App />)

  const table = await within(container).findByRole('table')
  for (const trail of apiTrails) {
    expect(
      await within(table).findByRole('cell', { name: trail.name }),
    ).toBeInTheDocument()
  }
})

test('does not fetch /api/trails while unauthenticated', async () => {
  authMocks.fetchAuthSession.mockResolvedValue({ tokens: undefined })
  authMocks.signInWithRedirect.mockReturnValue(new Promise(() => {}))
  render(<App />)

  await waitFor(() => expect(authMocks.signInWithRedirect).toHaveBeenCalledTimes(1))
  expect(fetchMock).not.toHaveBeenCalled()
})
