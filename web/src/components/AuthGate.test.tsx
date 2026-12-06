import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn(),
}))
vi.mock('../auth/config.ts', () => ({ initAuth: mocks.initAuth }))
vi.mock('aws-amplify/auth', () => mocks)

import { useHikersApi } from '../api/HikersApiContext.ts'
import AuthGate from './AuthGate.tsx'

const fetchMock = vi.fn()
afterEach(() => vi.unstubAllGlobals())
function ApiCaller({ canEdit }: { canEdit: boolean }) {
  const api = useHikersApi()
  return (<>
    <p>{canEdit ? 'editor' : 'viewer'}</p>
    <button type="button" onClick={() => { void api.parks.list() }}>Read</button>
    <button type="button" onClick={() => { void api.parks.create({ name: 'Bic' }) }}>Write</button>
  </>)
}
const renderApiCaller = async (status: number) => {
  mockSession({ accessToken: { toString: () => 'tok', payload: { 'cognito:groups': ['hikers-editor'] } }, idToken: { payload: {} } })
  fetchMock.mockResolvedValue(new Response('[]', { status })); vi.stubGlobal('fetch', fetchMock)
  render(<AuthGate>{({ canEdit }) => <ApiCaller canEdit={canEdit} />}</AuthGate>)
  return screen.findByRole('button', { name: 'Read' })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState({}, '', '/')
})

const renderGate = () => render(<AuthGate><p>Protected</p></AuthGate>)
const mockSession = (tokens?: unknown) => {
  mocks.initAuth.mockResolvedValue({})
  mocks.fetchAuthSession.mockResolvedValue({ tokens })
  mocks.signInWithRedirect.mockReturnValue(new Promise(() => {}))
  mocks.signOut.mockResolvedValue(undefined)
}
const mockSignedIn = (payload: Record<string, unknown> = { email: 'hiker@example.com' }) =>
  mockSession({ accessToken: {}, idToken: { payload } })

test('shows loading status while initializing auth', () => {
  mocks.initAuth.mockReturnValue(new Promise(() => {}))
  renderGate()
  expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  expect(screen.queryByText('Protected')).not.toBeInTheDocument()
})
test('shows config error alert when initAuth fails', async () => {
  mocks.initAuth.mockRejectedValue(new Error('HTTP 500'))
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent(/authentication configuration/i)
  expect(screen.queryByText('Protected')).not.toBeInTheDocument()
  expect(mocks.fetchAuthSession).not.toHaveBeenCalled()
  expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
})
test('renders user email and children when authenticated', async () => {
  mockSignedIn({ email: 'hiker@example.com' })
  renderGate()
  expect(await screen.findByText('Protected')).toBeInTheDocument()
  expect(screen.getByRole('banner')).toHaveTextContent('hiker@example.com')
})
test('falls back to cognito:username when idToken email is absent', async () => {
  mockSignedIn({ 'cognito:username': 'hiker1' })
  renderGate()
  expect(await screen.findByRole('banner')).toHaveTextContent('hiker1')
})
test('calls signOut when clicking Sign out', async () => {
  mockSignedIn()
  renderGate()
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(mocks.signOut).toHaveBeenCalledTimes(1)
})
test('shows alert when signOut rejects', async () => {
  mockSignedIn()
  mocks.signOut.mockRejectedValueOnce(new Error('Sign-out failed'))
  renderGate()
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Sign-out failed')
})
test('redirects to sign in when unauthenticated', async () => {
  mockSession()
  renderGate()
  await waitFor(() => expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1))
  expect(screen.getByRole('status')).toHaveTextContent(/redirecting/i)
  expect(screen.queryByText('Protected')).not.toBeInTheDocument()
})
test('shows alert without auto-redirecting on OAuth error param', async () => {
  window.history.replaceState({}, '', '/?error=access_denied&error_description=User+denied')
  mockSession()
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent('User denied')
  expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1)
})
test('shows alert and Sign in button when signInWithRedirect rejects', async () => {
  mockSession()
  mocks.signInWithRedirect.mockRejectedValueOnce(new Error('Network error'))
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
})
test('passes canEdit true to render-prop children for hikers-editor', async () => {
  mockSession({ accessToken: { payload: { 'cognito:groups': ['hikers-editor'] } }, idToken: { payload: { email: 'editor@example.com' } } })
  render(<AuthGate>{({ canEdit }) => <p>{canEdit ? 'editor' : 'viewer'}</p>}</AuthGate>)
  expect(await screen.findByText('editor')).toBeInTheDocument()
})
test('passes canEdit false to render-prop children for hikers-viewer', async () => {
  mockSession({ accessToken: { payload: { 'cognito:groups': ['hikers-viewer'] } }, idToken: { payload: { email: 'viewer@example.com' } } })
  render(<AuthGate>{({ canEdit }) => <p>{canEdit ? 'editor' : 'viewer'}</p>}</AuthGate>)
  expect(await screen.findByText('viewer')).toBeInTheDocument()
})
test('provides a Hikers API client that calls the API with the session access token', async () => {
  fireEvent.click(await renderApiCaller(200))
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/parks', { method: 'GET', headers: { Authorization: 'Bearer tok' } }))
})
test('replaces the app with a session-expired alert when the API reports 401', async () => {
  fireEvent.click(await renderApiCaller(401))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('button', { name: 'Read' })).not.toBeInTheDocument()
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign in again' }))
  expect(mocks.signInWithRedirect).toHaveBeenCalledWith({ options: { prompt: 'LOGIN' } })
})
test('replaces the app with a no-access alert when a read is forbidden', async () => {
  fireEvent.click(await renderApiCaller(403))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('You do not have access to Hikers')
  expect(screen.queryByRole('button', { name: 'Read' })).not.toBeInTheDocument()
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign out' }))
  expect(mocks.signOut).toHaveBeenCalledTimes(1)
})
test('turns canEdit off and keeps the app when a write is forbidden', async () => {
  await renderApiCaller(403)
  expect(screen.getByText('editor')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Write' }))
  expect(await screen.findByText('viewer')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('You can no longer edit Hikers.')
  expect(screen.getByRole('button', { name: 'Read' })).toBeInTheDocument()
})
