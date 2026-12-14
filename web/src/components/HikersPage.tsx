import type { Hiker } from '../types/hiker.ts'
import Banner from './Banner.tsx'
import { UserRoundIcon } from './icons.tsx'
import { useHikers } from './useHikers.ts'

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

function HikerRow({ hiker, email }: { hiker: Hiker; email: string }) {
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
    </li>
  )
}

function HikerGroup({ group, email }: { group: Group; email: string }) {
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
          {group.hikers.map((hiker) => <HikerRow key={hiker.id} hiker={hiker} email={email} />)}
        </ul>
      )}
    </section>
  )
}

function HikersPage({ email }: { email: string }) {
  const { status, hikers, retry } = useHikers()
  const groups: Group[] = [
    { title: 'Habituels', hint: 'proposés en premier quand on ajoute une sortie', hikers: hikers.filter((h) => !h.occasional) },
    { title: 'Occasionnels', hint: 'rangés à part, derrière « + occasionnels » dans « Qui était là »', hikers: hikers.filter((h) => h.occasional) },
  ]
  return (
    <main className="catalogue">
      <div className="catalogue-head">
        <div>
          <h1>Randonneurs</h1>
          <p className="catalogue-subtitle hikers-subtitle">Tous ceux qui sont venus avec nous. Un randonneur peut être lié à un profil, c'est-à-dire un compte qui se connecte à Hikers.</p>
        </div>
      </div>
      {status === 'error' ? (
        <Banner role="alert" action="Réessayer" onAction={retry}>Impossible de charger les randonneurs.</Banner>
      ) : status === 'loading' ? (
        <p role="status">Chargement des randonneurs…</p>
      ) : (
        <div className="hikers-groups">
          {groups.map((group) => <HikerGroup key={group.title} group={group} email={email} />)}
        </div>
      )}
    </main>
  )
}

export default HikersPage
