import { useEffect, useState, type ReactNode } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import { initAuth } from '../auth/config.ts'

type AuthState =
  | { status: 'loading' }
  | { status: 'config-error' }
  | { status: 'redirecting' }
  | { status: 'auth-error'; message: string }
  | { status: 'authenticated'; email: string }

function toMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Sign-in failed.'
}

function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  const handleSignIn = () => {
    setState({ status: 'redirecting' })
    void signInWithRedirect().catch((error: unknown) => {
      setState({ status: 'auth-error', message: toMessage(error) })
    })
  }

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
      try {
        const { tokens } = await fetchAuthSession()
        if (cancelled) return
        if (tokens?.accessToken) {
          const payload = tokens.idToken?.payload
          const email = [payload?.email, payload?.['cognito:username']].find(
            (v): v is string => typeof v === 'string',
          ) ?? ''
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
      } catch (error) {
        if (!cancelled) setState({ status: 'auth-error', message: toMessage(error) })
      }
    })()
    return () => { cancelled = true }
  }, [])

  if (state.status === 'config-error') {
    return <p role="alert">Failed to load authentication configuration.</p>
  }
  if (state.status === 'auth-error') {
    return (
      <div role="alert">
        <p>{state.message}</p>
        <button type="button" onClick={handleSignIn}>Sign in</button>
      </div>
    )
  }
  if (state.status === 'redirecting') return <p role="status">Redirecting to sign in…</p>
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
