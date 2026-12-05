import { useEffect, useState } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import type { Park, ParkInput } from '../types/park.ts'
import ParkForm, { type ParkFormErrors } from './ParkForm.tsx'
import ParkList from './ParkList.tsx'

type ParksStatus = 'loading' | 'ok' | 'unauthorized' | 'forbidden' | 'error'
type FormMode = { kind: 'create' } | null

const responseStatus = (res: Response): Exclude<ParksStatus, 'loading' | 'ok'> | null =>
  res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : res.ok ? null : 'error'

function ParksPage() {
  const [parks, setParks] = useState<Park[]>([])
  const [formMode, setFormMode] = useState<FormMode>(null)
  const [status, setStatus] = useState<ParksStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
        if (cancelled) return
        if (!accessToken) { setStatus('unauthorized'); return }
        const res = await fetch('/api/parks', { headers: { Authorization: `Bearer ${accessToken}` } })
        if (cancelled) return
        const failed = responseStatus(res)
        if (failed) { setStatus(failed); return }
        const data = (await res.json()) as Park[]
        if (!cancelled) { setParks(data); setStatus('ok') }
      } catch {
        if (!cancelled) setStatus('error')
      }
    })()
    return () => { cancelled = true }
  }, [attempt])

  const handleSavePark = async (input: ParkInput): Promise<ParkFormErrors | null> => {
    if (!formMode) return null
    const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
    if (!accessToken) { setStatus('unauthorized'); setFormMode(null); return null }
    const response = await fetch('/api/parks', {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    })
    const saved = (await response.json()) as Park
    setParks((current) => [...current, saved])
    setFormMode(null); return null
  }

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
      ) : status === 'error' ? (
        <div role="alert">
          <p>Could not load parks. Please try again.</p>
          <button type="button" onClick={() => { setStatus('loading'); setAttempt((c) => c + 1) }}>Retry</button>
        </div>
      ) : status === 'loading' ? (
        <p role="status">Loading parks…</p>
      ) : (
        <>
          {!formMode && <button type="button" onClick={() => setFormMode({ kind: 'create' })}>Add park</button>}
          {formMode && <ParkForm key="create" onSubmit={handleSavePark} onCancel={() => setFormMode(null)} />}
          {parks.length === 0 ? <p>No parks yet.</p> : <ParkList parks={parks} />}
        </>
      )}
    </main>
  )
}

export default ParksPage
