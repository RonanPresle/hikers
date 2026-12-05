import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({ fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn() }))
vi.mock('aws-amplify/auth', () => authMocks)

import type { Park } from '../types/park.ts'
import ParksPage from './ParksPage.tsx'

const apiParks: Park[] = [{ id: 'bic', name: 'Parc national du Bic' }]
const fetchMock = vi.fn()
const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const mockSession = (token: string | undefined = 'test-token') =>
  authMocks.fetchAuthSession.mockResolvedValue({ tokens: token ? { accessToken: { toString: () => token } } : undefined })

beforeEach(() => {
  authMocks.signInWithRedirect.mockResolvedValue(undefined); authMocks.signOut.mockResolvedValue(undefined)
  mockSession(); fetchMock.mockResolvedValue(jsonRes(200, apiParks)); vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

test('renders Parks heading and loading status while fetching parks', () => {
  fetchMock.mockReturnValue(new Promise(() => {}))
  render(<ParksPage />)
  expect(screen.getByRole('main')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'Parks' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading parks…')
})
test('fetches /api/parks with Bearer token and renders parks', async () => {
  render(<ParksPage />)
  expect(await screen.findByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks', { headers: { Authorization: 'Bearer test-token' } })
})
test('shows empty message when no parks are returned', async () => {
  fetchMock.mockResolvedValue(jsonRes(200, []))
  render(<ParksPage />)
  expect(await screen.findByText('No parks yet.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
