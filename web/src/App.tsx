import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { useHikersApi } from './api/HikersApiContext.ts'
import AppHeader from './components/AppHeader.tsx'
import AuthGate from './components/AuthGate.tsx'
import ParksPage from './components/ParksPage.tsx'
import TrailForm, { type TrailFormErrors } from './components/TrailForm.tsx'
import TrailList from './components/TrailList.tsx'
import type { Park } from './types/park.ts'
import type { Trail, TrailInput } from './types/trail.ts'

type TrailsStatus = 'loading' | 'ok' | 'error'
type FormMode = { kind: 'create' } | { kind: 'edit'; trail: Trail } | null

function TrailsView({ canEdit }: { canEdit: boolean }) {
  const api = useHikersApi()
  const [trails, setTrails] = useState<Trail[]>([])
  const [parks, setParks] = useState<Park[]>([])
  const [formMode, setFormMode] = useState<FormMode>(null)
  const [pendingDelete, setPendingDelete] = useState<Trail | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [status, setStatus] = useState<TrailsStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void Promise.all([api.trails.list(), canEdit ? api.parks.list() : null]).then(([loadedTrails, loadedParks]) => {
      if (cancelled || loadedTrails.kind === 'interrupted' || loadedParks?.kind === 'interrupted') return
      if (loadedTrails.kind === 'failed' || loadedParks?.kind === 'failed') { setStatus('error'); return }
      setParks(loadedParks?.value ?? []); setTrails(loadedTrails.value); setStatus('ok')
    })
    return () => { cancelled = true }
  }, [api, attempt, canEdit])

  const handleRetry = () => {
    setStatus('loading')
    setAttempt((count) => count + 1)
  }
  const handleSaveTrail = async (input: TrailInput): Promise<TrailFormErrors | null> => {
    const mode = formMode
    if (!mode) return null
    const outcome = mode.kind === 'edit' ? await api.trails.update(mode.trail.id, input) : await api.trails.create(input)
    switch (outcome.kind) {
      case 'ok':
        setTrails((current) => mode.kind === 'edit' ? current.map((t) => (t.id === outcome.value.id ? outcome.value : t)) : [...current, outcome.value])
        setFormMode(null); return null
      case 'invalid': return { form: outcome.message, fields: outcome.fields }
      case 'conflict': return { form: outcome.message }
      case 'failed': return { form: 'Could not save trail. Please try again.' }
      case 'interrupted': return null
    }
  }
  const handleConfirmDelete = async () => {
    const trail = pendingDelete
    if (!trail || deleting) return
    setDeleting(true)
    const outcome = await api.trails.remove(trail.id)
    setDeleting(false); setPendingDelete(null)
    if (outcome.kind === 'ok') {
      setTrails((current) => current.filter((t) => t.id !== trail.id))
      setFormMode((current) => current?.kind === 'edit' && current.trail.id === trail.id ? null : current)
    } else if (outcome.kind === 'failed') setDeleteError('Could not delete trail. Please try again.')
  }

  return (
    <main>
      <h1>Hikers</h1>
      {status === 'error' ? (
        <div role="alert">
          <p>Could not load trails. Please try again.</p>
          <button type="button" onClick={handleRetry}>Retry</button>
        </div>
      ) : status === 'loading' ? (
        <p role="status">Loading trails…</p>
      ) : (
        <>
          {canEdit && !formMode && <button type="button" onClick={() => { setDeleteError(null); setFormMode({ kind: 'create' }) }}>Add trail</button>}
          {canEdit && formMode && (
            <TrailForm
              key={formMode.kind === 'edit' ? formMode.trail.id : 'create'} parks={parks}
              initialTrail={formMode.kind === 'edit' ? formMode.trail : undefined}
              onSubmit={handleSaveTrail} onCancel={() => setFormMode(null)}
            />
          )}
          {deleteError && <div role="alert">{deleteError}</div>}
          {pendingDelete && (
            <div role="dialog" aria-label="Confirm deletion">
              <p>{`Delete "${pendingDelete.name}"?`}</p>
              <button type="button" disabled={deleting} onClick={() => { void handleConfirmDelete() }}>Confirm delete</button>
              <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</button>
            </div>
          )}
          {trails.length === 0 ? <p>No trails yet.</p> : (
            <TrailList
              trails={trails}
              onEdit={canEdit ? (trail) => { setDeleteError(null); setFormMode({ kind: 'edit', trail }) } : undefined}
              onDelete={canEdit ? (trail) => { setDeleteError(null); setPendingDelete(trail) } : undefined}
            />
          )}
        </>
      )}
    </main>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthGate>
        {({ email, canEdit, notEditor, signOut }) => (
          <>
            <AppHeader email={email} canEdit={canEdit} onSignOut={signOut} />
            {notEditor && <p role="status">You can no longer edit Hikers.</p>}
            {canEdit && (
              <nav aria-label="Sections">
                <Link to="/">Trails</Link>
                <Link to="/parks">Parks</Link>
              </nav>
            )}
            <Routes>
              <Route path="/" element={<TrailsView canEdit={canEdit} />} />
              <Route path="/parks" element={canEdit ? <ParksPage /> : <Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </>
        )}
      </AuthGate>
    </BrowserRouter>
  )
}

export default App
