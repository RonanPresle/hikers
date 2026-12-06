import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({ initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn() }))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'
import type { Park } from './types/park.ts'
import type { Trail } from './types/trail.ts'

const apiParks: Park[] = [{ id: 'bic', name: 'Parc national du Bic' }]
const apiTrails: Trail[] = [{ id: 'trail-1', name: 'Mont Royal Loop', parkId: 'mont-royal', parkName: 'Parc du Mont-Royal', lengthKm: 5.2, elevationGainM: 180 }]
const fetchMock = vi.fn()
const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const mockSession = (groups: string[]) => authMocks.fetchAuthSession.mockResolvedValue({
  tokens: { accessToken: { toString: () => 'test-token', payload: { 'cognito:groups': groups } }, idToken: { payload: { email: 'user@example.com' } } },
})

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  authMocks.initAuth.mockResolvedValue({}); authMocks.signInWithRedirect.mockResolvedValue(undefined); authMocks.signOut.mockResolvedValue(undefined)
  mockSession(['hikers-editor'])
  fetchMock.mockImplementation((url: string) => Promise.resolve(url === '/api/parks' ? jsonRes(200, apiParks) : jsonRes(200, apiTrails)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { window.history.replaceState({}, '', '/'); vi.unstubAllGlobals(); vi.clearAllMocks() })

test('shows Trails and Parks navigation links for hikers-editor', async () => {
  render(<App />)
  const nav = await screen.findByRole('navigation', { name: 'Sections' })
  expect(within(nav).getByRole('link', { name: 'Trails' })).toHaveAttribute('href', '/')
  expect(within(nav).getByRole('link', { name: 'Parks' })).toHaveAttribute('href', '/parks')
})
test('hides navigation links for hikers-viewer', async () => {
  mockSession(['hikers-viewer']); render(<App />)
  expect(await screen.findByRole('heading', { name: 'Hikers' })).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Parks' })).not.toBeInTheDocument()
})
test('navigates between Parks and Trails when editor clicks nav links', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: 'Parks' }))
  expect(await screen.findByRole('heading', { name: 'Parks' })).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Trails' }))
  expect(await screen.findByRole('heading', { name: 'Hikers' })).toBeInTheDocument()
})
test('renders ParksPage when editor opens /parks directly', async () => {
  window.history.replaceState({}, '', '/parks')
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Parks' })).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
})
test('redirects hikers-viewer from /parks to / without fetching /api/parks', async () => {
  window.history.replaceState({}, '', '/parks')
  mockSession(['hikers-viewer']); render(<App />)
  expect(await screen.findByRole('heading', { name: 'Hikers' })).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/')
  expect(fetchMock).not.toHaveBeenCalledWith('/api/parks', expect.anything())
})
test('redirects unknown paths to /', async () => {
  window.history.replaceState({}, '', '/unknown')
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Hikers' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/')
})
