import { useEffect, useState } from 'react'
import TrailList from './components/TrailList.tsx'
import type { Trail } from './types/trail.ts'

function App() {
  const [trails] = useState<Trail[]>([])

  useEffect(() => {
    void fetch('/api/trails')
  }, [])

  return (
    <main>
      <h1>Hikers</h1>
      <TrailList trails={trails} />
    </main>
  )
}

export default App
