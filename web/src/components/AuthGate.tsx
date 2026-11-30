import { useEffect, useState, type ReactNode } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import { initAuth } from '../auth/config.ts'

type AuthGateProps = {
  children: ReactNode
}

type AuthState =
  | { status: 'loading' }
  | { status: 'config-error' }
  | { status: 'redirecting' }
  | { status: 'auth-error'; message: string }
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
        return
      }
      const params = new URLSearchParams(window.location.search)
      const oauthError = params.get('error')
      if (oauthError) {
        setState({ status: 'auth-error', message: params.get('error_description') || oauthError })
        return
      }
      setState({ status: 'redirecting' })
      await signInWithRedirect()
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (state.status === 'config-error') {
    return <p role="alert">Failed to load authentication configuration.</p>
  }
  if (state.status === 'auth-error') {
    return (
      <div role="alert">
        <p>{state.message}</p>
        <button type="button" onClick={() => void signInWithRedirect()}>Sign in</button>
      </div>
    )
  }
  if (state.status === 'redirecting') {
    return <p role="status">Redirecting to sign in…</p>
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
