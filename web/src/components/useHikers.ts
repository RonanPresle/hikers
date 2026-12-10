import { useEffect, useState } from 'react'
import { useHikersApi } from '../api/HikersApiContext.ts'
import type { HikerRemoveOutcome, SaveOutcome } from '../api/hikersApi.ts'
import { LOCALE } from '../locale.ts'
import type { Hiker, HikerInput } from '../types/hiker.ts'

export type HikersStatus = 'loading' | 'ok' | 'error'

// The API's list order: regular Hikers first; then the caller's own Hiker, the most Hikes, the name.
const byListOrder = (a: Hiker, b: Hiker): number =>
  Number(a.occasional) - Number(b.occasional) ||
  Number(b.mine) - Number(a.mine) ||
  b.hikeCount - a.hikeCount ||
  a.name.localeCompare(b.name, LOCALE)

/** The Hikers, loaded once and kept in the order the API lists them as they are added, renamed or removed. */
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

  const create = async (input: HikerInput): Promise<SaveOutcome<Hiker>> => {
    const outcome = await api.hikers.create(input)
    if (outcome.kind === 'ok') setHikers((current) => [...current, outcome.value].sort(byListOrder))
    return outcome
  }

  const rename = async (hiker: Hiker, input: HikerInput): Promise<SaveOutcome<Hiker>> => {
    const outcome = await api.hikers.rename(hiker.id, input)
    if (outcome.kind === 'ok') {
      setHikers((current) => current.map((h) => (h.id === hiker.id ? outcome.value : h)).sort(byListOrder))
    }
    return outcome
  }

  const remove = async (hiker: Hiker): Promise<HikerRemoveOutcome> => {
    const outcome = await api.hikers.remove(hiker.id)
    if (outcome.kind === 'ok') setHikers((current) => current.filter((h) => h.id !== hiker.id))
    return outcome
  }

  return { status, hikers, retry, create, rename, remove }
}
