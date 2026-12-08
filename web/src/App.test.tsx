import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn(),
}))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'
import type { Trail } from './types/trail.ts'

const apiTrails: Trail[] = [
  { id: 'trail-1', name: 'Mont Royal Loop', parkId: 'mont-royal', parkName: 'Parc du Mont-Royal', lengthKm: 5.2, elevationGainM: 180 },
  { id: 'trail-2', name: 'Lachine Canal Path', parkId: 'canal-lachine', parkName: 'Canal de Lachine', lengthKm: 13.5, elevationGainM: null },
]

const fetchMock = vi.fn()

beforeEach(() => {
  authMocks.initAuth.mockResolvedValue({})
  authMocks.fetchAuthSession.mockResolvedValue({
    tokens: {
      accessToken: { toString: () => 'test-access-token' },
      idToken: { payload: { email: 'hiker@example.com' } },
    },
  })
  authMocks.signInWithRedirect.mockResolvedValue(undefined)
  authMocks.signOut.mockResolvedValue(undefined)
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(apiTrails) })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('renders the app header and the Catalogue page', async () => {
  render(<App />)

  expect(await screen.findByRole('banner')).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { level: 1, name: 'Catalogue' }),
  ).toBeInTheDocument()
})

test('signs out from the header', async () => {
  render(<App />)

  fireEvent.click(
    await screen.findByRole('button', { name: 'hiker@example.com (lecture seule) · Se déconnecter' }),
  )
  expect(authMocks.signOut).toHaveBeenCalledTimes(1)
})

test('fetches trails from /api/trails with Bearer access token', async () => {
  render(<App />)

  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith('/api/trails', {
      method: 'GET',
      headers: { Authorization: 'Bearer test-access-token' },
    }),
  )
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

test('shows forbidden alert and hides trail table on 403 response', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 403, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Tu n\'as pas accès à Hikers.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('calls signOut when clicking Se déconnecter in the 403 alert', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 403, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Se déconnecter' }))
  expect(authMocks.signOut).toHaveBeenCalledTimes(1)
})

test('shows session expired alert and hides trail table on 401 response', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Ta session a expiré. Reconnecte-toi.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('calls signInWithRedirect when clicking Se reconnecter in the 401 alert', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Se reconnecter' }))
  expect(authMocks.signInWithRedirect).toHaveBeenCalledWith({ options: { prompt: 'LOGIN' } })
})

test('prompts to sign in again without calling fetch when access token is missing', async () => {
  authMocks.fetchAuthSession
    .mockResolvedValueOnce({
      tokens: {
        accessToken: { toString: () => 'test-access-token' },
        idToken: { payload: { email: 'hiker@example.com' } },
      },
    })
    .mockResolvedValue({ tokens: undefined })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Ta session a expiré. Reconnecte-toi.')
  expect(within(alert).getByRole('button', { name: 'Se reconnecter' })).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})
