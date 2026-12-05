import { useEffect, useState } from 'react'
import { fetchAuthSession } from 'aws-amplify/auth'
import type { Park } from '../types/park.ts'
import ParkList from './ParkList.tsx'

type ParksStatus = 'loading' | 'ok'

function ParksPage() {
  const [parks, setParks] = useState<Park[]>([])
  const [status, setStatus] = useState<ParksStatus>('loading')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
      if (cancelled || !accessToken) return
      const res = await fetch('/api/parks', { headers: { Authorization: `Bearer ${accessToken}` } })
      if (cancelled) return
      const data = (await res.json()) as Park[]
      if (!cancelled) { setParks(data); setStatus('ok') }
    })()
    return () => { cancelled = true }
  }, [])

  return (
    <main>
      <h1>Parks</h1>
      {status === 'loading' ? <p role="status">Loading parks…</p> : parks.length === 0 ? <p>No parks yet.</p> : <ParkList parks={parks} />}
    </main>
  )
}

export default ParksPage
