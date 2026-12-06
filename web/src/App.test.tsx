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

test('renders the Hikers heading', async () => {
  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Hikers' }),
  ).toBeInTheDocument()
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
  expect(alert).toHaveTextContent('You do not have access to Hikers')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('calls signOut when clicking Sign out in the 403 alert', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 403, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign out' }))
  expect(authMocks.signOut).toHaveBeenCalledTimes(1)
})

test('shows session expired alert and hides trail table on 401 response', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('calls signInWithRedirect when clicking Sign in again in the 401 alert', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign in again' }))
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
    .mockResolvedValueOnce({ tokens: undefined })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(within(alert).getByRole('button', { name: 'Sign in again' })).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('shows loading status and hides trail table while fetching trails', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}))
  render(<App />)

  const status = await screen.findByText('Loading trails…')
  expect(status).toHaveAttribute('role', 'status')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('shows empty catalogue message and hides trail table when api returns no trails', async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve([]) })
  render(<App />)

  expect(await screen.findByText('No trails yet.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('shows error alert with Retry button and hides trail table on 500 response', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 500, json: () => Promise.resolve({}) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Could not load trails. Please try again.')
  expect(within(alert).getByRole('button', { name: 'Retry' })).toHaveAttribute('type', 'button')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('shows error alert and hides trail table when fetching trails rejects', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  render(<App />)

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Could not load trails. Please try again.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('refetches trails and renders them when clicking Retry after an error', async () => {
  fetchMock
    .mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.resolve({}) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve(apiTrails) })
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))

  const table = await screen.findByRole('table')
  expect(within(table).getByRole('cell', { name: apiTrails[0].name })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('shows loading status while retry request is in flight', async () => {
  fetchMock
    .mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.resolve({}) })
    .mockReturnValueOnce(new Promise(() => {}))
  render(<App />)

  const alert = await screen.findByRole('alert')
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))

  expect(screen.getByRole('status')).toHaveTextContent('Loading trails…')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
})
