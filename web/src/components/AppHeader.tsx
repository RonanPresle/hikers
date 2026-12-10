import { Link, NavLink } from 'react-router-dom'
import { EyeIcon, MountainIcon, UserIcon } from './icons.tsx'

type AppHeaderProps = {
  email: string
  canEdit: boolean
  onSignOut: () => void
}

function AppHeader({ email, canEdit, onSignOut }: AppHeaderProps) {
  const signOutLabel = email ? `${email}${canEdit ? '' : ' (lecture seule)'} · Se déconnecter` : 'Se déconnecter'

  return (
    <header className="app-header">
      <div className="nav app-header-bar">
        <Link to="/" className="app-brand">
          <span className="app-logo"><MountainIcon size={17} /></span>
          <span className="nav-brand">Hikers</span>
        </Link>
        <nav aria-label="Principale" className="app-nav">
          <NavLink to="/randonneurs" className="app-nav-link">Randonneurs</NavLink>
          <NavLink to="/" end className="app-nav-link">Catalogue</NavLink>
        </nav>
        <div className="app-header-end">
          {!canEdit && (
            <span className="app-badge" title="Accès en lecture seule : tu peux tout consulter, mais rien modifier.">
              <EyeIcon size={15} />Lecture seule
            </span>
          )}
          <button type="button" className="btn btn-secondary btn-icon app-avatar" title={signOutLabel} aria-label={signOutLabel} onClick={onSignOut}>
            {email ? email.charAt(0).toUpperCase() : <UserIcon size={17} />}
          </button>
        </div>
      </div>
    </header>
  )
}

export default AppHeader
