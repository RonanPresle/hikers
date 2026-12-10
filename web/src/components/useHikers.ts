import { useEffect, useState } from 'react'
import { useHikersApi } from '../api/HikersApiContext.ts'
import type { Hiker } from '../types/hiker.ts'

export type HikersStatus = 'loading' | 'ok' | 'error'

/** The Hikers, loaded once, in the order the API lists them. */
export function useHikers() {
  const api = useHikersApi()
  const [hikers, setHikers] = useState<Hiker[]>([])
  const [status, setStatus] = useState<HikersStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void api.hikers.list().then((loaded) => {
      if (cancelled || loaded.kind === 'interrupted') return
      if (loaded.kind === 'failed') { setStatus('error'); return }
      setHikers(loaded.value); setStatus('ok')
    })
    return () => { cancelled = true }
  }, [api, attempt])

  const retry = () => { setStatus('loading'); setAttempt((count) => count + 1) }

  return { status, hikers, retry }
}
