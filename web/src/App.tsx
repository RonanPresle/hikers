import { useEffect, useState } from 'react'
import AuthGate from './components/AuthGate.tsx'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

function TrailsView() {
  const [trails, setTrails] = useState<Trail[]>([])

  useEffect(() => {
    void fetch('/api/trails')
      .then((response) => response.json() as Promise<Trail[]>)
      .then(setTrails)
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
