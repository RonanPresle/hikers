import { useEffect, useState } from 'react'
import { fetchAuthSession } from 'aws-amplify/auth'
import AuthGate from './components/AuthGate.tsx'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

function TrailsView() {
  const [trails, setTrails] = useState<Trail[]>([])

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
        if (cancelled || !response.ok) return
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

  return (
    <main>
      <h1>Hikers</h1>
      <TrailList trails={trails} />
    </main>
  )
}

function App() {
  return <AuthGate><TrailsView /></AuthGate>
}

export default App
