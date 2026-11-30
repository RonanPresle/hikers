import { useEffect, useState } from 'react'
import { fetchAuthSession, signOut } from 'aws-amplify/auth'
import AuthGate from './components/AuthGate.tsx'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

type TrailsStatus = 'ok' | 'forbidden'

function TrailsView() {
  const [trails, setTrails] = useState<Trail[]>([])
  const [status, setStatus] = useState<TrailsStatus>('ok')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { tokens } = await fetchAuthSession()
        if (cancelled) return
        const accessToken = tokens?.accessToken?.toString()
        const response = await fetch('/api/trails', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (cancelled) return
        if (response.status === 403) {
          setStatus('forbidden')
          return
        }
        if (!response.ok) return
        const data = (await response.json()) as Trail[]
        if (!cancelled) setTrails(data)
      } catch {
        return
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleSignOut = () => {
    void signOut().catch(() => {})
  }

  return (
    <main>
      <h1>Hikers</h1>
      {status === 'forbidden' ? (
        <div role="alert">
          <p>You do not have access to Hikers</p>
          <button type="button" onClick={handleSignOut}>Sign out</button>
        </div>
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
