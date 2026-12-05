import { useEffect, useState } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import type { Park, ParkInput } from '../types/park.ts'
import ParkForm, { type ParkFormErrors } from './ParkForm.tsx'
import ParkList from './ParkList.tsx'

type ParksStatus = 'loading' | 'ok' | 'unauthorized' | 'forbidden' | 'error'
type FormMode = { kind: 'create' } | { kind: 'edit'; park: Park } | null

const responseStatus = (res: Response): Exclude<ParksStatus, 'loading' | 'ok'> | null =>
  res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : res.ok ? null : 'error'

function ParksPage() {
  const [parks, setParks] = useState<Park[]>([])
  const [formMode, setFormMode] = useState<FormMode>(null)
  const [pendingDelete, setPendingDelete] = useState<Park | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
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
      } catch { if (!cancelled) setStatus('error') }
    })()
    return () => { cancelled = true }
  }, [attempt])

  const handleSavePark = async (input: ParkInput): Promise<ParkFormErrors | null> => {
    const mode = formMode
    if (!mode) return null
    try {
      const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
      if (!accessToken) { setStatus('unauthorized'); setFormMode(null); return null }
      const response = await fetch(
        mode.kind === 'edit' ? `/api/parks/${encodeURIComponent(mode.park.id)}` : '/api/parks',
        { method: mode.kind === 'edit' ? 'PUT' : 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) },
      )
      if (response.status === 401 || response.status === 403) { setStatus(response.status === 401 ? 'unauthorized' : 'forbidden'); setFormMode(null); return null }
      if (response.status === 400) {
        const data = (await response.json().catch(() => ({}))) as { error?: string; issues?: Array<{ path: string; message: string }> }
        return { form: data.error ?? 'Invalid park', fields: Object.fromEntries((data.issues ?? []).map((i) => [i.path, i.message])) }
      }
      if (response.status === 409) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        return { form: data.error ?? 'A park with this name already exists' }
      }
      if (!response.ok) return { form: 'Could not save park. Please try again.' }
      const saved = (await response.json()) as Park
      setParks((current) => mode.kind === 'edit' ? current.map((p) => (p.id === saved.id ? saved : p)) : [...current, saved])
      setFormMode(null); return null
    } catch { return { form: 'Could not save park. Please try again.' } }
  }

  const handleConfirmDelete = async () => {
    const park = pendingDelete
    if (!park || deleting) return
    setDeleting(true)
    try {
      const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
      if (!accessToken) { setStatus('unauthorized'); setPendingDelete(null); setFormMode(null); return }
      const response = await fetch(`/api/parks/${encodeURIComponent(park.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } })
      if (response.status === 401 || response.status === 403) {
        setStatus(response.status === 401 ? 'unauthorized' : 'forbidden'); setPendingDelete(null); setFormMode(null); return
      }
      if (response.status === 409) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        setPendingDelete(null); setDeleteError(data.error ?? 'Cannot delete a park that still has trails'); return
      }
      if (!response.ok) { setPendingDelete(null); setDeleteError('Could not delete park. Please try again.'); return }
      setParks((current) => current.filter((p) => p.id !== park.id))
      setPendingDelete(null)
      setFormMode((current) => current?.kind === 'edit' && current.park.id === park.id ? null : current)
    } catch { setPendingDelete(null); setDeleteError('Could not delete park. Please try again.') } finally { setDeleting(false) }
  }

  return (
    <main>
      <h1>Parks</h1>
      {status === 'unauthorized' ? (
        <div role="alert"><p>Your session has expired. Please sign in again.</p><button type="button" onClick={() => { void signInWithRedirect({ options: { prompt: 'LOGIN' } }).catch(() => {}) }}>Sign in again</button></div>
      ) : status === 'forbidden' ? (
        <div role="alert"><p>You do not have access to Hikers</p><button type="button" onClick={() => { void signOut().catch(() => {}) }}>Sign out</button></div>
      ) : status === 'error' ? (
        <div role="alert"><p>Could not load parks. Please try again.</p><button type="button" onClick={() => { setStatus('loading'); setAttempt((c) => c + 1) }}>Retry</button></div>
      ) : status === 'loading' ? <p role="status">Loading parks…</p> : (
        <>
          {!formMode && <button type="button" onClick={() => { setDeleteError(null); setFormMode({ kind: 'create' }) }}>Add park</button>}
          {formMode && <ParkForm key={formMode.kind === 'edit' ? formMode.park.id : 'create'} initialPark={formMode.kind === 'edit' ? formMode.park : undefined} onSubmit={handleSavePark} onCancel={() => setFormMode(null)} />}
          {deleteError && <div role="alert">{deleteError}</div>}
          {pendingDelete && (
            <div role="dialog" aria-label="Confirm deletion">
              <p>{`Delete "${pendingDelete.name}"?`}</p>
              <button type="button" disabled={deleting} onClick={() => { void handleConfirmDelete() }}>Confirm delete</button>
              <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</button>
            </div>
          )}
          {parks.length === 0 ? <p>No parks yet.</p> : <ParkList parks={parks} onEdit={(park) => { setDeleteError(null); setFormMode({ kind: 'edit', park }) }} onDelete={(park) => { setDeleteError(null); setPendingDelete(park) }} />}
        </>
      )}
    </main>
  )
}

export default ParksPage
