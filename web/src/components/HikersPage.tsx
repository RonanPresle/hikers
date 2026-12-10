import { useState } from 'react'
import type { SaveOutcome } from '../api/hikersApi.ts'
import type { Hiker, HikerInput } from '../types/hiker.ts'
import { onHikesLabel } from '../i18n/fr.ts'
import Banner from './Banner.tsx'
import DeleteConfirmation from './DeleteConfirmation.tsx'
import { formErrors, refusalLabel } from './formErrors.ts'
import { UserRoundIcon } from './icons.tsx'
import NameForm from './NameForm.tsx'
import UnlinkConfirmation from './UnlinkConfirmation.tsx'
import { useHikers } from './useHikers.ts'

const HIKER_SAVE_FAILED = "Impossible d'enregistrer le randonneur. Réessaie."
const HIKER_REMOVE_FAILED = 'Impossible de supprimer le randonneur. Réessaie.'
const HIKER_UNLINK_FAILED = 'Impossible de délier le randonneur. Réessaie.'

type Group = { title: string; hint: string; hikers: Hiker[] }

// One of the design's 7 avatar colours (.hiker-avatar-0 to -6), steady for a Hiker whatever the list order.
const AVATAR_COLOURS = 7
const avatarColour = (id: string) => {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return hash % AVATAR_COLOURS
}

// The Hike count; the date of the last Hike joins it with the Hikes (feature 3).
const hikesText = (count: number) => (count === 0 ? 'Aucune sortie' : `${count} sortie${count > 1 ? 's' : ''}`)

// The row's profile badge: whose profile the Hiker is linked to, styled by .hiker-profile-<link>.
type ProfileBadge = { link: 'me' | 'linked' | 'none'; text: string }
const profileBadge = (hiker: Hiker, email: string): ProfileBadge => {
  if (hiker.mine) return { link: 'me', text: `C'est toi · ${email}` }
  return hiker.linked ? { link: 'linked', text: 'Lié à un profil' } : { link: 'none', text: 'Aucun profil lié' }
}

// Absent for a Viewer, who gets no row actions. `claimTitle` says what « C'est moi » does to the caller's link.
type RowActions = {
  claimTitle: string
  onClaim: (hiker: Hiker) => void
  onUnlink: (hiker: Hiker) => void
  onToggleOccasional: (hiker: Hiker) => void
  onRename: (hiker: Hiker) => void
  onRemove: (hiker: Hiker) => void
} | undefined

// A Hiker on Hikes can't be removed: the button stays, greyed out, and says why (ADR 0001).
function RemoveButton({ hiker, onRemove }: { hiker: Hiker; onRemove: (hiker: Hiker) => void }) {
  const onHikes = hiker.hikeCount > 0
  return (
    <button
      type="button" className="btn btn-ghost hiker-action hiker-action-muted" onClick={() => onRemove(hiker)}
      aria-disabled={onHikes} title={onHikes ? onHikesLabel(hiker.name, hiker.hikeCount) : undefined}
    >Supprimer</button>
  )
}

function HikerRow({ hiker, email, actions }: { hiker: Hiker; email: string; actions: RowActions }) {
  const badge = profileBadge(hiker, email)
  return (
    <li className="hiker-row">
      <div className="hiker-id">
        <span aria-hidden="true" className={`hiker-avatar hiker-avatar-${avatarColour(hiker.id)}`}>{hiker.name.charAt(0).toUpperCase()}</span>
        <div className="hiker-text">
          <h3 className="hiker-name">{hiker.name}</h3>
          <span className="hiker-meta">{hikesText(hiker.hikeCount)}</span>
        </div>
      </div>
      <span className={`hiker-profile hiker-profile-${badge.link}`}><UserRoundIcon size={14} />{badge.text}</span>
      {actions && (
        <div className="hiker-actions">
          {hiker.linked ? (
            <button type="button" className="btn btn-ghost hiker-action" onClick={() => actions.onUnlink(hiker)}>Délier</button>
          ) : (
            <button type="button" className="btn btn-secondary hiker-claim" title={actions.claimTitle} onClick={() => actions.onClaim(hiker)}>C'est moi</button>
          )}
          <button type="button" className="btn btn-ghost hiker-action" onClick={() => actions.onToggleOccasional(hiker)}>
            {hiker.occasional ? 'Rendre habituel' : 'Rendre occasionnel'}
          </button>
          <button type="button" className="btn btn-ghost hiker-action" onClick={() => actions.onRename(hiker)}>Modifier</button>
          <RemoveButton hiker={hiker} onRemove={actions.onRemove} />
        </div>
      )}
    </li>
  )
}

function HikerGroup({ group, email, actions }: { group: Group; email: string; actions: RowActions }) {
  const titleId = `hikers-${group.title}`
  return (
    <section className="hikers-group" aria-labelledby={titleId}>
      <div className="hikers-group-head">
        <h2 id={titleId}>{group.title}</h2>
        <span className="hikers-group-hint">{group.hikers.length} · {group.hint}</span>
      </div>
      {group.hikers.length === 0 ? (
        <p className="hikers-empty">Personne pour l'instant.</p>
      ) : (
        <ul className="hikers-list">
          {group.hikers.map((hiker) => <HikerRow key={hiker.id} hiker={hiker} email={email} actions={actions} />)}
        </ul>
      )}
    </section>
  )
}

// The two groups, after a notice telling an Editor with no Hiker to claim theirs (a Viewer can't claim).
function HikerGroups({ hikers, email, actions }: { hikers: Hiker[]; email: string; actions: RowActions }) {
  const groups: Group[] = [
    { title: 'Habituels', hint: 'proposés en premier quand on ajoute une sortie', hikers: hikers.filter((h) => !h.occasional) },
    { title: 'Occasionnels', hint: 'rangés à part, derrière « + occasionnels » dans « Qui était là »', hikers: hikers.filter((h) => h.occasional) },
  ]
  return (
    <>
      {actions && !hikers.some((h) => h.mine) && (
        <p role="status" className="app-notice">Ton profil ({email}) n'est lié à aucun randonneur. Trouve-toi dans la liste et choisis « C'est moi ».</p>
      )}
      <div className="hikers-groups">
        {groups.map((group) => <HikerGroup key={group.title} group={group} email={email} actions={actions} />)}
      </div>
    </>
  )
}

const claimTitle = (email: string, myHiker: Hiker | undefined) => myHiker
  ? `Lier à ton profil (${email}). ${myHiker.name} ne sera plus lié à ton profil.`
  : `Lier à ton profil (${email})`

// « Délier » asks first; the confirmation goes away with the Editor rights.
function useUnlinkFlow(canEdit: boolean, unlink: (hiker: Hiker) => Promise<SaveOutcome<Hiker>>, setPageError: (error: string | null) => void) {
  const [pending, setPending] = useState<Hiker | null>(null)
  const [unlinking, setUnlinking] = useState(false)
  const confirmation = canEdit ? pending : null
  const confirm = async (hiker: Hiker) => {
    if (unlinking) return
    setUnlinking(true)
    const error = refusalLabel(await unlink(hiker), HIKER_UNLINK_FAILED)
    setUnlinking(false); setPending(null); setPageError(error)
  }
  const dialog = confirmation && (
    <UnlinkConfirmation
      hiker={confirmation} unlinking={unlinking}
      onCancel={() => { if (!unlinking) setPending(null) }} onConfirm={() => { void confirm(confirmation) }}
    />
  )
  return { dialog, ask: (hiker: Hiker) => { setPageError(null); setPending(hiker) } }
}

type HikersPageProps = { email: string; canEdit: boolean; notEditor: boolean }

function HikersPage({ email, canEdit, notEditor }: HikersPageProps) {
  const { status, hikers, retry, create, rename, setOccasional, claim, unlink, remove } = useHikers()
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<Hiker | null>(null)
  const [pendingRemoval, setPendingRemoval] = useState<Hiker | null>(null)
  const [removing, setRemoving] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [noticeDismissed, setNoticeDismissed] = useState(false)
  // The confirmation goes away with the Editor rights.
  const confirmation = canEdit ? pendingRemoval : null
  const unlinkFlow = useUnlinkFlow(canEdit, unlink, setPageError)
  const handleAdd = async (input: HikerInput) => {
    const outcome = await create(input)
    if (outcome.kind === 'ok') setAdding(false)
    return formErrors(outcome, HIKER_SAVE_FAILED)
  }
  const handleRename = async (hiker: Hiker, input: HikerInput) => {
    const outcome = await rename(hiker, input)
    if (outcome.kind === 'ok') setRenaming(null)
    return formErrors(outcome, HIKER_SAVE_FAILED)
  }
  // No confirmation: the row moves to the other group at once.
  const toggleOccasional = async (hiker: Hiker) => {
    setPageError(null)
    setPageError(refusalLabel(await setOccasional(hiker, !hiker.occasional), HIKER_SAVE_FAILED))
  }
  // No confirmation: the link moves at once.
  const handleClaim = async (hiker: Hiker) => {
    setPageError(null)
    setPageError(refusalLabel(await claim(hiker), HIKER_SAVE_FAILED))
  }
  const myHiker = hikers.find((h) => h.mine)
  const askToRename = (hiker: Hiker) => { setPageError(null); setRenaming(hiker) }
  const askToRemove = (hiker: Hiker) => {
    if (hiker.hikeCount > 0) { setPageError(onHikesLabel(hiker.name, hiker.hikeCount)); return }
    setPageError(null); setPendingRemoval(hiker)
  }
  const removalError = async (hiker: Hiker) => {
    const outcome = await remove(hiker)
    return outcome.kind === 'on_hikes' ? onHikesLabel(hiker.name, outcome.hikeCount) : refusalLabel(outcome, HIKER_REMOVE_FAILED)
  }
  const handleConfirmRemoval = async () => {
    if (!confirmation || removing) return
    setRemoving(true)
    const error = await removalError(confirmation)
    setRemoving(false); setPendingRemoval(null); setPageError(error)
  }
  return (
    <main className="catalogue">
      <div className="catalogue-head">
        <div>
          <h1>Randonneurs</h1>
          <p className="catalogue-subtitle hikers-subtitle">Tous ceux qui sont venus avec nous. Un randonneur peut être lié à un profil, c'est-à-dire un compte qui se connecte à Hikers.</p>
        </div>
        {canEdit && status === 'ok' && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>Ajouter un randonneur</button>}
      </div>
      {pageError && <Banner role="alert" action="Fermer" onAction={() => setPageError(null)}>{pageError}</Banner>}
      {notEditor && !noticeDismissed && (
        <Banner role="status" action="Fermer" onAction={() => setNoticeDismissed(true)}>Tu ne peux plus modifier Hikers.</Banner>
      )}
      {/* The form goes away with the Editor rights. */}
      {confirmation && (
        <DeleteConfirmation
          name={confirmation.name} deleting={removing}
          onCancel={() => { if (!removing) setPendingRemoval(null) }} onConfirm={() => { void handleConfirmRemoval() }}
        />
      )}
      {unlinkFlow.dialog}
      {canEdit && adding && <NameForm title="Ajouter un randonneur" fieldId="hiker-name" initialName="" onSubmit={handleAdd} onCancel={() => setAdding(false)} />}
      {canEdit && renaming && (
        <NameForm
          key={renaming.id} title="Modifier le randonneur" fieldId="hiker-name" initialName={renaming.name}
          onSubmit={(input) => handleRename(renaming, input)} onCancel={() => setRenaming(null)}
        />
      )}
      {status === 'error' ? (
        <Banner role="alert" action="Réessayer" onAction={retry}>Impossible de charger les randonneurs.</Banner>
      ) : status === 'loading' ? (
        <p role="status">Chargement des randonneurs…</p>
      ) : (
        <HikerGroups
          hikers={hikers} email={email}
          actions={canEdit ? {
            claimTitle: claimTitle(email, myHiker), onClaim: (hiker) => { void handleClaim(hiker) },
            onUnlink: unlinkFlow.ask,
            onToggleOccasional: (hiker) => { void toggleOccasional(hiker) }, onRename: askToRename, onRemove: askToRemove,
          } : undefined}
        />
      )}
    </main>
  )
}

export default HikersPage
