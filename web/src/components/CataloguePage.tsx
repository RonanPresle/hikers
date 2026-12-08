import { useState, type ReactNode } from 'react'
import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'
import Dialog from './Dialog.tsx'
import { formErrors, type FormErrors, type SaveMessages } from './formErrors.ts'
import ParkForm from './ParkForm.tsx'
import ParkList from './ParkList.tsx'
import TrailForm from './TrailForm.tsx'
import TrailList, { ParkFilter } from './TrailList.tsx'
import { useCatalogue } from './useCatalogue.ts'

const TRAIL_MESSAGES: SaveMessages = {
  invalid: "Ce sentier n'est pas valide.",
  conflict: 'Un sentier avec ce nom existe déjà dans ce parc',
  failed: "Impossible d'enregistrer le sentier. Réessaie.",
}
const PARK_MESSAGES: SaveMessages = {
  invalid: "Ce parc n'est pas valide.",
  conflict: 'Un parc avec ce nom existe déjà',
  failed: "Impossible d'enregistrer le parc. Réessaie.",
}

type Tab = 'trails' | 'parks'
type Editing = { kind: 'trail'; trail: Trail | null } | { kind: 'park'; park: Park | null }
type PendingDelete = { kind: 'trail'; trail: Trail } | { kind: 'park'; park: Park }

type BannerProps = { role: 'alert' | 'status'; action: string; onAction: () => void; children: ReactNode }

function Banner({ role, action, onAction, children }: BannerProps) {
  return (
    <div role={role} className="app-banner">
      {children}
      <button type="button" className="btn btn-ghost app-banner-action" onClick={onAction}>{action}</button>
    </div>
  )
}

type CatalogueToolbarProps = {
  tab: Tab
  onTab: (tab: Tab) => void
  trails: Trail[]
  parks: Park[]
  parkFilter: string
  onParkFilter: (parkId: string) => void
}

function CatalogueToolbar({ tab, onTab, trails, parks, parkFilter, onParkFilter }: CatalogueToolbarProps) {
  const tabs: [Tab, string][] = [['trails', `Sentiers (${trails.length})`], ['parks', `Parcs (${parks.length})`]]
  return (
    <div className="catalogue-toolbar">
      <div className="seg" role="radiogroup" aria-label="Catalogue">
        {tabs.map(([value, label]) => (
          <label key={value} className="seg-opt"><input type="radio" name="catalogue-tab" checked={tab === value} onChange={() => onTab(value)} />{label}</label>
        ))}
      </div>
      {tab === 'trails' && trails.length > 0 && <ParkFilter trails={trails} value={parkFilter} onChange={onParkFilter} />}
    </div>
  )
}

function AddButton({ tab, onAdd }: { tab: Tab; onAdd: (next: Editing) => void }) {
  return tab === 'trails'
    ? <button type="button" className="btn btn-primary" onClick={() => onAdd({ kind: 'trail', trail: null })}>Ajouter un sentier</button>
    : <button type="button" className="btn btn-primary" onClick={() => onAdd({ kind: 'park', park: null })}>Ajouter un parc</button>
}

type EditFormProps = {
  form: Editing
  parks: Park[]
  onSaveTrail: (input: TrailInput) => Promise<FormErrors | null>
  onSavePark: (input: ParkInput) => Promise<FormErrors | null>
  onCancel: () => void
}

function EditForm({ form, parks, onSaveTrail, onSavePark, onCancel }: EditFormProps) {
  switch (form.kind) {
    case 'trail':
      return <TrailForm key={form.trail?.id ?? 'create'} parks={parks} initialTrail={form.trail ?? undefined} onSubmit={onSaveTrail} onCancel={onCancel} />
    case 'park':
      return <ParkForm key={form.park?.id ?? 'create'} initialPark={form.park ?? undefined} onSubmit={onSavePark} onCancel={onCancel} />
  }
}

type DeleteConfirmationProps = { confirmation: PendingDelete; deleting: boolean; onCancel: () => void; onConfirm: () => void }

function DeleteConfirmation({ confirmation, deleting, onCancel, onConfirm }: DeleteConfirmationProps) {
  const name = confirmation.kind === 'trail' ? confirmation.trail.name : confirmation.park.name
  return (
    <Dialog title={`Supprimer « ${name} » ?`} onClose={onCancel}>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" disabled={deleting} onClick={onCancel}>Annuler</button>
        <button type="button" className="btn btn-primary" disabled={deleting} onClick={onConfirm}>Supprimer</button>
      </div>
    </Dialog>
  )
}

type CatalogueTableProps = {
  tab: Tab
  trails: Trail[]
  parks: Park[]
  parkFilter: string
  // Absent for a Viewer, who gets no row actions.
  onEdit: ((next: Editing) => void) | undefined
  onDelete: ((next: PendingDelete) => void) | undefined
}

function CatalogueTable({ tab, trails, parks, parkFilter, onEdit, onDelete }: CatalogueTableProps) {
  switch (tab) {
    case 'trails':
      return trails.length === 0 ? <p className="app-table-empty">Rien ici pour l’instant.</p> : (
        <TrailList
          trails={trails} parkId={parkFilter}
          onEdit={onEdit && ((trail) => onEdit({ kind: 'trail', trail }))}
          onDelete={onDelete && ((trail) => onDelete({ kind: 'trail', trail }))}
        />
      )
    case 'parks':
      return parks.length === 0 ? <p className="app-table-empty">Rien ici pour l’instant.</p> : (
        <ParkList
          parks={parks} trails={trails}
          onEdit={onEdit && ((park) => onEdit({ kind: 'park', park }))}
          onDelete={onDelete && ((park) => onDelete({ kind: 'park', park }))}
        />
      )
  }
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
    return formErrors(outcome, TRAIL_MESSAGES)
  }
  const handleSavePark = async (input: ParkInput) => {
    if (form?.kind !== 'park') return null
    const outcome = await catalogue.savePark(form.park, input)
    if (outcome.kind === 'ok') setEditing(null)
    return formErrors(outcome, PARK_MESSAGES)
  }
  const deleteTrail = async (trail: Trail) => {
    const outcome = await catalogue.removeTrail(trail)
    if (outcome.kind === 'ok') stopEditingIf((e) => e.kind === 'trail' && e.trail?.id === trail.id)
    return outcome.kind === 'failed' ? 'Impossible de supprimer le sentier. Réessaie.' : null
  }
  const deletePark = async (park: Park) => {
    const outcome = await catalogue.removePark(park)
    switch (outcome.kind) {
      case 'ok': stopEditingIf((e) => e.kind === 'park' && e.park?.id === park.id); return null
      case 'interrupted': return null
      case 'conflict': return 'Impossible de supprimer un parc qui contient encore des sentiers'
      case 'failed': return 'Impossible de supprimer le parc. Réessaie.'
    }
  }
  const cancelDelete = () => { if (!deleting) setPendingDelete(null) }
  const handleConfirmDelete = async () => {
    if (!confirmation || deleting) return
    setDeleting(true)
    const error = confirmation.kind === 'trail' ? await deleteTrail(confirmation.trail) : await deletePark(confirmation.park)
    setDeleting(false); setPendingDelete(null); setPageError(error)
  }

  return (
    <main className="catalogue">
      <div className="catalogue-head">
        <div>
          <h1>Catalogue</h1>
          <p className="catalogue-subtitle">Les sentiers et parcs qu'on peut associer à une sortie.</p>
        </div>
        {canEdit && status === 'ok' && <AddButton tab={tab} onAdd={startEditing} />}
      </div>
      {notEditor && !noticeDismissed && (
        <Banner role="status" action="Fermer" onAction={() => setNoticeDismissed(true)}>Tu ne peux plus modifier Hikers.</Banner>
      )}
      {status === 'error' ? (
        <Banner role="alert" action="Réessayer" onAction={catalogue.retry}>Impossible de charger le catalogue.</Banner>
      ) : status === 'loading' ? (
        <p role="status">Chargement du catalogue…</p>
      ) : (
        <>
          <CatalogueToolbar tab={tab} onTab={setTab} trails={trails} parks={parks} parkFilter={parkFilter} onParkFilter={setParkFilter} />
          {pageError && <Banner role="alert" action="Fermer" onAction={() => setPageError(null)}>{pageError}</Banner>}
          {form && <EditForm form={form} parks={parks} onSaveTrail={handleSaveTrail} onSavePark={handleSavePark} onCancel={() => setEditing(null)} />}
          {confirmation && <DeleteConfirmation confirmation={confirmation} deleting={deleting} onCancel={cancelDelete} onConfirm={() => { void handleConfirmDelete() }} />}
          <div className="app-table-wrap">
            <CatalogueTable
              tab={tab} trails={trails} parks={parks} parkFilter={parkFilter}
              onEdit={canEdit ? startEditing : undefined}
              onDelete={canEdit ? askToDelete : undefined}
            />
          </div>
        </>
      )}
    </main>
  )
}

export default CataloguePage
