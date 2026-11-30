import type { ReactNode } from 'react'

type AuthGateProps = {
  children: ReactNode
}

function AuthGate(_props: AuthGateProps) {
  return <p role="status">Loading…</p>
}

export default AuthGate
