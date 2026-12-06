import { Link } from 'react-router-dom'
import { EyeIcon, MountainIcon, UserIcon } from './icons.tsx'

type AppHeaderProps = {
  email: string
  canEdit: boolean
  onSignOut: () => void
}

function AppHeader({ email, canEdit, onSignOut }: AppHeaderProps) {
  const signOutLabel = email ? `${email} · Sign out` : 'Sign out'

  return (
    <header className="app-header">
      <div className="nav app-header-bar">
        <Link to="/" className="app-brand">
          <span className="app-logo"><MountainIcon size={17} /></span>
          <span className="nav-brand">Hikers</span>
        </Link>
        <nav aria-label="Main" className="app-nav">
          <Link to="/" aria-current="page" className="app-nav-link">Catalogue</Link>
        </nav>
        <div className="app-header-end">
          {!canEdit && (
            <span className="app-badge" title="You can browse everything but change nothing.">
              <EyeIcon size={15} />Read-only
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
