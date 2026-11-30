import { render, screen } from '@testing-library/react'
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

test('shows loading status while initializing auth', () => {
  mocks.initAuth.mockReturnValue(new Promise(() => {}))
  render(<AuthGate><p>Protected</p></AuthGate>)
  expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  expect(screen.queryByText('Protected')).not.toBeInTheDocument()
})
