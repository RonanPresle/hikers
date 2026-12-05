import { useEffect, useState } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import AuthGate from './components/AuthGate.tsx'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

type TrailsStatus = 'loading' | 'ok' | 'unauthorized' | 'forbidden' | 'error'

function TrailsView() {
  const [trails, setTrails] = useState<Trail[]>([])
  const [status, setStatus] = useState<TrailsStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { tokens } = await fetchAuthSession()
        if (cancelled) return
        const accessToken = tokens?.accessToken?.toString()
        if (!accessToken) {
          setStatus('unauthorized')
          return
        }
        const response = await fetch('/api/trails', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (cancelled) return
        if (response.status === 401) {
          setStatus('unauthorized')
          return
        }
        if (response.status === 403) {
          setStatus('forbidden')
          return
        }
        if (!response.ok) {
          setStatus('error')
          return
        }
        const data = (await response.json()) as Trail[]
        if (!cancelled) {
          setTrails(data)
          setStatus('ok')
        }
      } catch {
        if (!cancelled) setStatus('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [attempt])

  const handleSignIn = () => {
    void signInWithRedirect({ options: { prompt: 'LOGIN' } }).catch(() => {})
  }
  const handleSignOut = () => {
    void signOut().catch(() => {})
  }
  const handleRetry = () => {
    setStatus('loading')
    setAttempt((count) => count + 1)
  }

  return (
    <main>
      <h1>Hikers</h1>
      {status === 'unauthorized' ? (
        <div role="alert">
          <p>Your session has expired. Please sign in again.</p>
          <button type="button" onClick={handleSignIn}>Sign in again</button>
        </div>
      ) : status === 'forbidden' ? (
        <div role="alert">
          <p>You do not have access to Hikers</p>
          <button type="button" onClick={handleSignOut}>Sign out</button>
        </div>
      ) : status === 'error' ? (
        <div role="alert">
          <p>Could not load trails. Please try again.</p>
          <button type="button" onClick={handleRetry}>Retry</button>
        </div>
      ) : status === 'loading' ? (
        <p role="status">Loading trails…</p>
      ) : trails.length === 0 ? (
        <p>No trails yet.</p>
      ) : (
        <TrailList trails={trails} />
      )}
    </main>
  )
}

function App() {
  return <AuthGate><TrailsView /></AuthGate>
}

export default App
