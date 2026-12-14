import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({ initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn() }))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'

const fetchMock = vi.fn()

beforeEach(() => {
  authMocks.initAuth.mockResolvedValue({})
  authMocks.fetchAuthSession.mockResolvedValue({
    tokens: { accessToken: { toString: () => 'test-token', payload: { 'cognito:groups': ['hikers-editor'] } }, idToken: { payload: { email: 'user@example.com' } } },
  })
  fetchMock.mockImplementation(() => Promise.resolve(new Response('[]', { status: 200 })))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { window.history.replaceState({}, '', '/'); vi.unstubAllGlobals(); vi.clearAllMocks() })

test.each(['/parks', '/unknown'])('redirects %s to the Catalogue page on /', async (path) => {
  window.history.replaceState({}, '', path)
  render(<App />)
  expect(await screen.findByRole('heading', { level: 1, name: 'Catalogue' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/')
})

test('opens the Randonneurs page on /randonneurs', async () => {
  window.history.replaceState({}, '', '/randonneurs')
  render(<App />)
  expect(await screen.findByRole('heading', { level: 1, name: 'Randonneurs' })).toBeInTheDocument()
  expect(await screen.findByRole('region', { name: 'Habituels' })).toBeInTheDocument()
})
