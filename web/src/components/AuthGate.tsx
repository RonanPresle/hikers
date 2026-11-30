import { useEffect, useState, type ReactNode } from 'react'
import { initAuth } from '../auth/config.ts'

type AuthGateProps = {
  children: ReactNode
}

type AuthState = { status: 'loading' } | { status: 'config-error' }

function AuthGate(_props: AuthGateProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    void initAuth().catch(() => {
      if (!cancelled) setState({ status: 'config-error' })
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (state.status === 'config-error') {
    return <p role="alert">Failed to load authentication configuration.</p>
  }
  return <p role="status">Loading…</p>
}

export default AuthGate
