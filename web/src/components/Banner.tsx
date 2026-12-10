import type { ReactNode } from 'react'

type BannerProps = { role: 'alert' | 'status'; action: string; onAction: () => void; children: ReactNode }

/** A pill message across the page, with one action such as « Fermer » or « Réessayer ». */
function Banner({ role, action, onAction, children }: BannerProps) {
  return (
    <div role={role} className="app-banner">
      {children}
      <button type="button" className="btn btn-ghost app-banner-action" onClick={onAction}>{action}</button>
    </div>
  )
}

export default Banner
