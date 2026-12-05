import { useEffect, useState } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import type { Park } from '../types/park.ts'
import ParkList from './ParkList.tsx'

type ParksStatus = 'loading' | 'ok' | 'unauthorized' | 'forbidden'

function ParksPage() {
  const [parks, setParks] = useState<Park[]>([])
  const [status, setStatus] = useState<ParksStatus>('loading')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
      if (cancelled) return
      if (!accessToken) { setStatus('unauthorized'); return }
      const res = await fetch('/api/parks', { headers: { Authorization: `Bearer ${accessToken}` } })
      if (cancelled) return
      if (res.status === 401 || res.status === 403) { setStatus(res.status === 401 ? 'unauthorized' : 'forbidden'); return }
      const data = (await res.json()) as Park[]
      if (!cancelled) { setParks(data); setStatus('ok') }
    })()
    return () => { cancelled = true }
  }, [])

  return (
    <main>
      <h1>Parks</h1>
      {status === 'unauthorized' ? (
        <div role="alert">
          <p>Your session has expired. Please sign in again.</p>
          <button type="button" onClick={() => { void signInWithRedirect({ options: { prompt: 'LOGIN' } }).catch(() => {}) }}>Sign in again</button>
        </div>
      ) : status === 'forbidden' ? (
        <div role="alert">
          <p>You do not have access to Hikers</p>
          <button type="button" onClick={() => { void signOut().catch(() => {}) }}>Sign out</button>
        </div>
      ) : status === 'loading' ? (
        <p role="status">Loading parks…</p>
      ) : parks.length === 0 ? (
        <p>No parks yet.</p>
      ) : (
        <ParkList parks={parks} />
      )}
    </main>
  )
}

export default ParksPage
