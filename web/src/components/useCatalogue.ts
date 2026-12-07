import { useEffect, useState } from 'react'
import { useHikersApi } from '../api/HikersApiContext.ts'
import type { ParkRemoveOutcome, RemoveOutcome, SaveOutcome } from '../api/hikersApi.ts'
import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

export type CatalogueStatus = 'loading' | 'ok' | 'error'

const upsert = <T extends { id: string }>(items: readonly T[], item: T): T[] =>
  items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item]

/**
 * The Catalogue's Trails and Parks, loaded once and kept in step with every change saved through it:
 * renaming a Park renames it on its Trails too.
 */
export function useCatalogue() {
  const api = useHikersApi()
  const [trails, setTrails] = useState<Trail[]>([])
  const [parks, setParks] = useState<Park[]>([])
  const [status, setStatus] = useState<CatalogueStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void Promise.all([api.trails.list(), api.parks.list()]).then(([loadedTrails, loadedParks]) => {
      if (cancelled || loadedTrails.kind === 'interrupted' || loadedParks.kind === 'interrupted') return
      if (loadedTrails.kind === 'failed' || loadedParks.kind === 'failed') { setStatus('error'); return }
      setTrails(loadedTrails.value); setParks(loadedParks.value); setStatus('ok')
    })
    return () => { cancelled = true }
  }, [api, attempt])

  const retry = () => { setStatus('loading'); setAttempt((count) => count + 1) }

  const saveTrail = async (target: Trail | null, input: TrailInput): Promise<SaveOutcome<Trail>> => {
    const outcome = target ? await api.trails.update(target.id, input) : await api.trails.create(input)
    if (outcome.kind === 'ok') setTrails((current) => upsert(current, outcome.value))
    return outcome
  }
  const savePark = async (target: Park | null, input: ParkInput): Promise<SaveOutcome<Park>> => {
    const outcome = target ? await api.parks.update(target.id, input) : await api.parks.create(input)
    if (outcome.kind === 'ok') {
      const park = outcome.value
      setParks((current) => upsert(current, park))
      setTrails((current) => current.map((t) => (t.parkId === park.id ? { ...t, parkName: park.name } : t)))
    }
    return outcome
  }
  const removeTrail = async (trail: Trail): Promise<RemoveOutcome> => {
    const outcome = await api.trails.remove(trail.id)
    if (outcome.kind === 'ok') setTrails((current) => current.filter((t) => t.id !== trail.id))
    return outcome
  }
  const removePark = async (park: Park): Promise<ParkRemoveOutcome> => {
    const outcome = await api.parks.remove(park.id)
    if (outcome.kind === 'ok') setParks((current) => current.filter((p) => p.id !== park.id))
    return outcome
  }

  return { status, trails, parks, retry, saveTrail, savePark, removeTrail, removePark }
}
