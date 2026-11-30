import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  initAuth: vi.fn(),
  fetchAuthSession: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('../auth/config.ts', () => ({ initAuth: mocks.initAuth }))
vi.mock('aws-amplify/auth', () => ({
  fetchAuthSession: mocks.fetchAuthSession,
  signInWithRedirect: mocks.signInWithRedirect,
  signOut: mocks.signOut,
}))

import AuthGate from './AuthGate.tsx'

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState({}, '', '/')
})

const renderGate = () => render(<AuthGate><p>Protected</p></AuthGate>)

function mockSignedIn(payload: Record<string, unknown> = { email: 'hiker@example.com' }) {
  mocks.initAuth.mockResolvedValue({})
  mocks.fetchAuthSession.mockResolvedValue({ tokens: { accessToken: {}, idToken: { payload } } })
}

function mockSignedOut() {
  mocks.initAuth.mockResolvedValue({})
  mocks.fetchAuthSession.mockResolvedValue({ tokens: undefined })
  mocks.signInWithRedirect.mockReturnValue(new Promise(() => {}))
}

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

test('redirects to sign in when unauthenticated', async () => {
  mockSignedOut()
  renderGate()
  await waitFor(() => expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1))
  expect(screen.getByRole('status')).toHaveTextContent(/redirecting/i)
  expect(screen.queryByText('Protected')).not.toBeInTheDocument()
})

test('shows alert without auto-redirecting on OAuth error param', async () => {
  window.history.replaceState({}, '', '/?error=access_denied&error_description=User+denied')
  mockSignedOut()
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent('User denied')
  expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1)
})

test('shows alert and Sign in button when signInWithRedirect rejects', async () => {
  mockSignedOut()
  mocks.signInWithRedirect.mockRejectedValueOnce(new Error('Network error'))
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
})
