import { useEffect, useState } from 'react'
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { useHikersApi } from './api/HikersApiContext.ts'
import AuthGate from './components/AuthGate.tsx'
import ParksPage from './components/ParksPage.tsx'
import TrailForm, { type TrailFormErrors } from './components/TrailForm.tsx'
import TrailList from './components/TrailList.tsx'
import type { Park } from './types/park.ts'
import type { Trail, TrailInput } from './types/trail.ts'

type TrailsStatus = 'loading' | 'ok' | 'unauthorized' | 'forbidden' | 'error'
type FormMode = { kind: 'create' } | { kind: 'edit'; trail: Trail } | null

const responseStatus = (res: Response): Exclude<TrailsStatus, 'loading' | 'ok'> | null =>
  res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : res.ok ? null : 'error'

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
    void (async () => {
      try {
        const { tokens } = await fetchAuthSession()
        if (cancelled) return
        const accessToken = tokens?.accessToken?.toString()
        if (!accessToken) {
          setStatus('unauthorized')
          return
        }
        const headers = { Authorization: `Bearer ${accessToken}` }
        const [trailsRes, parksRes] = await Promise.all([
          fetch('/api/trails', { headers }),
          canEdit ? fetch('/api/parks', { headers }) : Promise.resolve(null),
        ])
        if (cancelled) return
        const failed = responseStatus(trailsRes) ?? (parksRes ? responseStatus(parksRes) : null)
        if (failed) { setStatus(failed); return }
        const data = (await trailsRes.json()) as Trail[]
        const loadedParks = parksRes ? ((await parksRes.json()) as Park[]) : []
        if (!cancelled) { setParks(loadedParks); setTrails(data); setStatus('ok') }
      } catch {
        if (!cancelled) setStatus('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [attempt, canEdit])

  const handleSignIn = () => {
    void signInWithRedirect({ options: { prompt: 'LOGIN' } }).catch(() => {})
  }
  const handleSignOut = () => {
    void signOut().catch(() => {})
  }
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
    try {
      const accessToken = (await fetchAuthSession()).tokens?.accessToken?.toString()
      if (!accessToken) { setStatus('unauthorized'); setPendingDelete(null); setFormMode(null); return }
      const response = await fetch(`/api/trails/${encodeURIComponent(trail.id)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (response.status === 401 || response.status === 403) {
        setStatus(response.status === 401 ? 'unauthorized' : 'forbidden'); setPendingDelete(null); setFormMode(null); return
      }
      if (!response.ok) {
        setPendingDelete(null)
        setDeleteError('Could not delete trail. Please try again.')
        return
      }
      setTrails((current) => current.filter((t) => t.id !== trail.id))
      setPendingDelete(null)
      setFormMode((current) => current?.kind === 'edit' && current.trail.id === trail.id ? null : current)
    } catch {
      setPendingDelete(null)
      setDeleteError('Could not delete trail. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main>
      <h1>Hikers</h1>
      {status === 'unauthorized' ? (
        <div role="alert">
          <p>Your session has expired. Please sign in again.</p>
          <button type="button" onClick={handleSignIn}>Sign in again</button>
        </div>
      ) : status === 'forbidden' ? (
        <div role="alert">
          <p>You do not have access to Hikers</p>
          <button type="button" onClick={handleSignOut}>Sign out</button>
        </div>
      ) : status === 'error' ? (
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
        {({ canEdit }) => (
          <>
            {canEdit && (
              <nav aria-label="Main">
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
