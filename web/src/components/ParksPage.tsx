import { useEffect, useState } from 'react'
import { useHikersApi } from '../api/HikersApiContext.ts'
import type { Park, ParkInput } from '../types/park.ts'
import ParkForm, { type ParkFormErrors } from './ParkForm.tsx'
import ParkList from './ParkList.tsx'

type ParksStatus = 'loading' | 'ok' | 'error'
type FormMode = { kind: 'create' } | { kind: 'edit'; park: Park } | null

function ParksPage() {
  const [parks, setParks] = useState<Park[]>([])
  const [formMode, setFormMode] = useState<FormMode>(null)
  const [pendingDelete, setPendingDelete] = useState<Park | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [status, setStatus] = useState<ParksStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  const api = useHikersApi()

  useEffect(() => {
    let cancelled = false
    void api.parks.list().then((outcome) => {
      if (cancelled) return
      if (outcome.kind === 'ok') { setParks(outcome.value); setStatus('ok') } else if (outcome.kind === 'failed') setStatus('error')
    })
    return () => { cancelled = true }
  }, [api, attempt])

  const handleSavePark = async (input: ParkInput): Promise<ParkFormErrors | null> => {
    const mode = formMode
    if (!mode) return null
    const outcome = mode.kind === 'edit' ? await api.parks.update(mode.park.id, input) : await api.parks.create(input)
    switch (outcome.kind) {
      case 'ok':
        setParks((current) => mode.kind === 'edit' ? current.map((p) => (p.id === outcome.value.id ? outcome.value : p)) : [...current, outcome.value])
        setFormMode(null); return null
      case 'invalid': return { form: outcome.message, fields: outcome.fields }
      case 'conflict': return { form: outcome.message }
      case 'failed': return { form: 'Could not save park. Please try again.' }
      case 'interrupted': return null
    }
  }

  const handleConfirmDelete = async () => {
    const park = pendingDelete
    if (!park || deleting) return
    setDeleting(true)
    const outcome = await api.parks.remove(park.id)
    setDeleting(false); setPendingDelete(null)
    if (outcome.kind === 'ok') {
      setParks((current) => current.filter((p) => p.id !== park.id))
      setFormMode((current) => current?.kind === 'edit' && current.park.id === park.id ? null : current)
    } else if (outcome.kind === 'conflict') setDeleteError(outcome.message)
    else if (outcome.kind === 'failed') setDeleteError('Could not delete park. Please try again.')
  }

  return (
    <main>
      <h1>Parks</h1>
      {status === 'error' ? (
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
