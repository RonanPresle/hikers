import { useEffect, useState, type ReactNode } from 'react'
import { fetchAuthSession, signOut } from 'aws-amplify/auth'
import { initAuth } from '../auth/config.ts'

type AuthGateProps = {
  children: ReactNode
}

type AuthState =
  | { status: 'loading' }
  | { status: 'config-error' }
  | { status: 'authenticated'; email: string }

function AuthGate({ children }: AuthGateProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        await initAuth()
      } catch {
        if (!cancelled) setState({ status: 'config-error' })
        return
      }
      if (cancelled) return
      const { tokens } = await fetchAuthSession()
      if (cancelled) return
      if (tokens?.accessToken) {
        const payload = tokens.idToken?.payload
        const email = typeof payload?.email === 'string'
          ? payload.email
          : typeof payload?.['cognito:username'] === 'string'
            ? payload['cognito:username']
            : ''
        setState({ status: 'authenticated', email })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (state.status === 'config-error') {
    return <p role="alert">Failed to load authentication configuration.</p>
  }
  if (state.status === 'authenticated') {
    return (
      <>
        <header>
          {state.email && <span>{state.email}</span>}
          <button type="button" onClick={() => void signOut()}>Sign out</button>
        </header>
        {children}
      </>
    )
  }
  return <p role="status">Loading…</p>
}

export default AuthGate
