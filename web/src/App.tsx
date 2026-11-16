import { useEffect, useState } from 'react'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

function App() {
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

export default App
