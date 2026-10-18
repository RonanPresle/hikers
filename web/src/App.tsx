import TrailList from './components/TrailList.tsx'
import { trails } from './data/trails.ts'

function App() {
  return (
    <main>
      <h1>Hikers</h1>
      <TrailList trails={trails} />
    </main>
  )
}

export default App
