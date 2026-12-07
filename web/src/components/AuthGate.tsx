import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import { createHikersApi } from '../api/hikersApi.ts'
import { HikersApiContext } from '../api/HikersApiContext.ts'
import { initAuth } from '../auth/config.ts'
import { isEditor } from '../auth/groups.ts'

type AuthState =
  | { status: 'loading' | 'config-error' | 'redirecting' | 'session-expired' | 'no-access' }
  | { status: 'auth-error'; message: string }
  | { status: 'authenticated'; email: string; canEdit: boolean; notEditor: boolean }

/** What the signed-in app needs from the session. `notEditor` turns on when a write is refused mid-session. */
export type Session = { email: string; canEdit: boolean; notEditor: boolean; signOut: () => void }

type AuthGateProps = { children: ReactNode | ((session: Session) => ReactNode) }

const toMessage = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Sign-in failed.'

function AuthGate({ children }: AuthGateProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const api = useMemo(() => createHikersApi({
    getAccessToken: async () => (await fetchAuthSession()).tokens?.accessToken?.toString(),
    onSessionExpired: () => setState({ status: 'session-expired' }),
    onNoAccess: () => setState({ status: 'no-access' }),
    onNotEditor: () => setState((s) => (s.status === 'authenticated' ? { ...s, canEdit: false, notEditor: true } : s)),
  }), [])

  const handleSignIn = () => {
    setState({ status: 'redirecting' })
    void signInWithRedirect().catch((e: unknown) => setState({ status: 'auth-error', message: toMessage(e) }))
  }
  const handleSignOut = () => {
    void signOut().catch((e: unknown) => setState({ status: 'auth-error', message: toMessage(e) }))
  }
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try { await initAuth() } catch {
        if (!cancelled) setState({ status: 'config-error' })
        return
      }
      if (cancelled) return
      try {
        const { tokens } = await fetchAuthSession()
        if (cancelled) return
        if (tokens?.accessToken) {
          const p = tokens.idToken?.payload
          const email = [p?.email, p?.['cognito:username']].find((v): v is string => typeof v === 'string') ?? ''
          setState({ status: 'authenticated', email, canEdit: isEditor(tokens.accessToken.payload), notEditor: false })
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
      } catch (e) {
        if (!cancelled) setState({ status: 'auth-error', message: toMessage(e) })
      }
    })()
    return () => { cancelled = true }
  }, [])
  if (state.status === 'config-error') return <p role="alert">Failed to load authentication configuration.</p>
  if (state.status === 'redirecting') return <p role="status">Redirecting to sign in…</p>
  if (state.status === 'session-expired') return (
    <div role="alert">
      <p>Your session has expired. Please sign in again.</p>
      <button type="button" onClick={() => { void signInWithRedirect({ options: { prompt: 'LOGIN' } }).catch(() => {}) }}>Sign in again</button>
    </div>
  )
  if (state.status === 'no-access') return (
    <div role="alert">
      <p>You do not have access to Hikers</p>
      <button type="button" onClick={handleSignOut}>Sign out</button>
    </div>
  )
  if (state.status === 'auth-error') return (
    <div role="alert">
      <p>{state.message}</p>
      <button type="button" onClick={handleSignIn}>Sign in</button>
    </div>
  )
  if (state.status === 'authenticated') {
    const { email, canEdit, notEditor } = state
    return (
      <HikersApiContext.Provider value={api}>
        {typeof children === 'function' ? children({ email, canEdit, notEditor, signOut: handleSignOut }) : children}
      </HikersApiContext.Provider>
    )
  }
  return <p role="status">Loading…</p>
}

export default AuthGate
