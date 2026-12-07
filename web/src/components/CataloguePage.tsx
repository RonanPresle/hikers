import { useState, type ReactNode } from 'react'
import type { SaveOutcome } from '../api/hikersApi.ts'
import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'
import Dialog from './Dialog.tsx'
import ParkForm from './ParkForm.tsx'
import ParkList from './ParkList.tsx'
import TrailForm, { type TrailFormErrors } from './TrailForm.tsx'
import TrailList, { ParkFilter } from './TrailList.tsx'
import { useCatalogue } from './useCatalogue.ts'

type Tab = 'trails' | 'parks'
type Editing = { kind: 'trail'; trail: Trail | null } | { kind: 'park'; park: Park | null }
type PendingDelete = { kind: 'trail'; trail: Trail } | { kind: 'park'; park: Park }

const formErrors = (outcome: SaveOutcome<unknown>, failedMessage: string): TrailFormErrors | null => {
  switch (outcome.kind) {
    case 'ok':
    case 'interrupted': return null
    case 'invalid': return { form: outcome.message, fields: outcome.fields }
    case 'conflict': return { form: outcome.message }
    case 'failed': return { form: failedMessage }
  }
}

function Banner({ role, onDismiss, children }: { role: 'alert' | 'status'; onDismiss: () => void; children: ReactNode }) {
  return (
    <div role={role} className="app-banner">
      {children}
      <button type="button" className="btn btn-ghost app-banner-dismiss" onClick={onDismiss}>Dismiss</button>
    </div>
  )
}

function CataloguePage({ canEdit, notEditor }: { canEdit: boolean; notEditor: boolean }) {
  const catalogue = useCatalogue()
  const { status, trails, parks } = catalogue
  const [tab, setTab] = useState<Tab>('trails')
  const [parkFilter, setParkFilter] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [noticeDismissed, setNoticeDismissed] = useState(false)
  // Forms and confirmations go away with the Editor rights, and don't come back.
  const form = canEdit ? editing : null
  const confirmation = canEdit ? pendingDelete : null

  const startEditing = (next: Editing) => { setPageError(null); setEditing(next) }
  const askToDelete = (next: PendingDelete) => { setPageError(null); setPendingDelete(next) }
  const stopEditingIf = (matches: (current: Editing) => boolean) => setEditing((current) => (current && matches(current) ? null : current))

  const handleSaveTrail = async (input: TrailInput) => {
    if (form?.kind !== 'trail') return null
    const outcome = await catalogue.saveTrail(form.trail, input)
    if (outcome.kind === 'ok') setEditing(null)
    return formErrors(outcome, 'Could not save trail. Please try again.')
  }
  const handleSavePark = async (input: ParkInput) => {
    if (form?.kind !== 'park') return null
    const outcome = await catalogue.savePark(form.park, input)
    if (outcome.kind === 'ok') setEditing(null)
    return formErrors(outcome, 'Could not save park. Please try again.')
  }
  const deleteTrail = async (trail: Trail) => {
    const outcome = await catalogue.removeTrail(trail)
    if (outcome.kind === 'ok') stopEditingIf((e) => e.kind === 'trail' && e.trail?.id === trail.id)
    return outcome.kind === 'failed' ? 'Could not delete trail. Please try again.' : null
  }
  const deletePark = async (park: Park) => {
    const outcome = await catalogue.removePark(park)
    switch (outcome.kind) {
      case 'ok': stopEditingIf((e) => e.kind === 'park' && e.park?.id === park.id); return null
      case 'interrupted': return null
      case 'conflict': return outcome.message
      case 'failed': return 'Could not delete park. Please try again.'
    }
  }
  const cancelDelete = () => { if (!deleting) setPendingDelete(null) }
  const handleConfirmDelete = async () => {
    if (!confirmation || deleting) return
    setDeleting(true)
    const error = confirmation.kind === 'trail' ? await deleteTrail(confirmation.trail) : await deletePark(confirmation.park)
    setDeleting(false); setPendingDelete(null); setPageError(error)
  }

  const tabs: [Tab, string][] = [['trails', `Trails (${trails.length})`], ['parks', `Parks (${parks.length})`]]

  return (
    <main className="catalogue">
      <div className="catalogue-head">
        <div>
          <h1>Catalogue</h1>
          <p className="catalogue-subtitle">Every trail we hike, grouped by park.</p>
        </div>
        {canEdit && status === 'ok' && (tab === 'trails'
          ? <button type="button" className="btn btn-primary" onClick={() => startEditing({ kind: 'trail', trail: null })}>Add trail</button>
          : <button type="button" className="btn btn-primary" onClick={() => startEditing({ kind: 'park', park: null })}>Add park</button>)}
      </div>
      {notEditor && !noticeDismissed && (
        <Banner role="status" onDismiss={() => setNoticeDismissed(true)}>You can no longer edit Hikers.</Banner>
      )}
      {status === 'error' ? (
        <div role="alert" className="app-banner">
          Could not load the catalogue.
          <button type="button" className="btn btn-ghost app-banner-dismiss" onClick={catalogue.retry}>Retry</button>
        </div>
      ) : status === 'loading' ? (
        <p role="status">Loading catalogue…</p>
      ) : (
        <>
          <div className="catalogue-toolbar">
            <div className="seg" role="radiogroup" aria-label="Catalogue">
              {tabs.map(([value, label]) => (
                <label key={value} className="seg-opt"><input type="radio" name="catalogue-tab" checked={tab === value} onChange={() => setTab(value)} />{label}</label>
              ))}
            </div>
            {tab === 'trails' && trails.length > 0 && <ParkFilter trails={trails} value={parkFilter} onChange={setParkFilter} />}
          </div>
          {pageError && <Banner role="alert" onDismiss={() => setPageError(null)}>{pageError}</Banner>}
          {form?.kind === 'trail' && (
            <TrailForm key={form.trail?.id ?? 'create'} parks={parks} initialTrail={form.trail ?? undefined} onSubmit={handleSaveTrail} onCancel={() => setEditing(null)} />
          )}
          {form?.kind === 'park' && (
            <ParkForm key={form.park?.id ?? 'create'} initialPark={form.park ?? undefined} onSubmit={handleSavePark} onCancel={() => setEditing(null)} />
          )}
          {confirmation && (
            <Dialog title={`Delete "${confirmation.kind === 'trail' ? confirmation.trail.name : confirmation.park.name}"?`} onClose={cancelDelete}>
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" disabled={deleting} onClick={cancelDelete}>Cancel</button>
                <button type="button" className="btn btn-primary" disabled={deleting} onClick={() => { void handleConfirmDelete() }}>Delete</button>
              </div>
            </Dialog>
          )}
          <div className="app-table-wrap">
            {tab === 'trails' && (trails.length === 0 ? <p className="app-table-empty">No trails yet.</p> : (
              <TrailList
                trails={trails} parkId={parkFilter}
                onEdit={canEdit ? (trail) => startEditing({ kind: 'trail', trail }) : undefined}
                onDelete={canEdit ? (trail) => askToDelete({ kind: 'trail', trail }) : undefined}
              />
            ))}
            {tab === 'parks' && (parks.length === 0 ? <p className="app-table-empty">No parks yet.</p> : (
              <ParkList
                parks={parks} trails={trails}
                onEdit={canEdit ? (park) => startEditing({ kind: 'park', park }) : undefined}
                onDelete={canEdit ? (park) => askToDelete({ kind: 'park', park }) : undefined}
              />
            ))}
          </div>
        </>
      )}
    </main>
  )
}

export default CataloguePage
