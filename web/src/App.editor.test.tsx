import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn(),
}))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'
import type { Park } from './types/park.ts'
import type { Trail } from './types/trail.ts'

const apiParks: Park[] = [
  { id: 'mont-royal', name: 'Parc du Mont-Royal' },
  { id: 'bic', name: 'Parc national du Bic' },
]
const apiTrails: Trail[] = [
  { id: 'trail-1', name: 'Mont Royal Loop', parkId: 'mont-royal', parkName: 'Parc du Mont-Royal', lengthKm: 5.2, elevationGainM: 180 },
]
const fetchMock = vi.fn()
const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const mockSession = (groups: string[]) => authMocks.fetchAuthSession.mockResolvedValue({
  tokens: {
    accessToken: { toString: () => 'test-token', payload: { 'cognito:groups': groups } },
    idToken: { payload: { email: 'editor@example.com' } },
  },
})

beforeEach(() => {
  authMocks.initAuth.mockResolvedValue({})
  authMocks.signInWithRedirect.mockResolvedValue(undefined)
  authMocks.signOut.mockResolvedValue(undefined)
  mockSession(['hikers-editor'])
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/parks' ? jsonRes(200, apiParks) : jsonRes(200, apiTrails)),
  )
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

test('shows Add trail and Edit buttons and fetches /api/parks for hikers-editor', async () => {
  render(<App />)

  expect(await screen.findByRole('button', { name: 'Add trail' })).toHaveAttribute('type', 'button')
  expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/parks', { headers: { Authorization: 'Bearer test-token' } }))
})

test('hides Add trail and Edit buttons and skips /api/parks for hikers-viewer', async () => {
  mockSession(['hikers-viewer'])
  render(<App />)

  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add trail' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith('/api/parks', expect.anything())
})

test('shows Add trail button on empty catalogue for hikers-editor', async () => {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/parks' ? jsonRes(200, apiParks) : jsonRes(200, [])),
  )
  render(<App />)

  expect(await screen.findByText('No trails yet.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add trail' })).toBeInTheDocument()
})
