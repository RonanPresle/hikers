import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

export type Ok<T> = { kind: 'ok'; value: T }
export type Failed = { kind: 'failed' }
/** Access changed mid-call and AuthGate has already been told: the caller just stops. */
export type Interrupted = { kind: 'interrupted' }
export type ListOutcome<T> = Ok<T[]> | Failed | Interrupted
export type Invalid = { kind: 'invalid'; message: string; fields: Record<string, string> }
export type Conflict = { kind: 'conflict'; message: string }
export type SaveOutcome<T> = Ok<T> | Invalid | Conflict | Failed | Interrupted
export type RemoveOutcome = { kind: 'ok' } | Failed | Interrupted
export type ParkRemoveOutcome = RemoveOutcome | Conflict

export type HikersApiDeps = {
  getAccessToken: () => Promise<string | undefined>
  onSessionExpired: () => void
  onNoAccess: () => void
  onNotEditor: () => void
  fetch?: typeof fetch
}

export type HikersApi = {
  parks: {
    list: () => Promise<ListOutcome<Park>>
    create: (input: ParkInput) => Promise<SaveOutcome<Park>>
    update: (id: string, input: ParkInput) => Promise<SaveOutcome<Park>>
    remove: (id: string) => Promise<ParkRemoveOutcome>
  }
  trails: {
    list: () => Promise<ListOutcome<Trail>>
    create: (input: TrailInput) => Promise<SaveOutcome<Trail>>
    update: (id: string, input: TrailInput) => Promise<SaveOutcome<Trail>>
    remove: (id: string) => Promise<RemoveOutcome>
  }
}

const INTERRUPTED: Interrupted = { kind: 'interrupted' }
const FAILED: Failed = { kind: 'failed' }

type ErrorBody = { error?: string; issues?: Array<{ path: string; message: string }> }
const readError = async (res: Response): Promise<ErrorBody> => (await res.json().catch(() => ({}))) as ErrorBody

const PARK_MESSAGES = { invalid: 'Invalid park', conflict: 'A park with this name already exists' }
const TRAIL_MESSAGES = { invalid: 'Invalid trail', conflict: 'A trail with this name already exists in this park' }

export function createHikersApi(deps: HikersApiDeps): HikersApi {
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init))

  const send = async (method: string, path: string, body?: unknown): Promise<Response | Interrupted | Failed> => {
    try {
      const token = await deps.getAccessToken()
      if (!token) { deps.onSessionExpired(); return INTERRUPTED }
      const auth = { Authorization: `Bearer ${token}` }
      const res = await doFetch(path, body === undefined
        ? { method, headers: auth }
        : { method, headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (res.status === 401) { deps.onSessionExpired(); return INTERRUPTED }
      if (res.status === 403) { (method === 'GET' ? deps.onNoAccess : deps.onNotEditor)(); return INTERRUPTED }
      return res
    } catch { return FAILED }
  }

  const readOk = async <T>(res: Response): Promise<Ok<T> | Failed> => {
    try { return { kind: 'ok', value: (await res.json()) as T } } catch { return FAILED }
  }

  const list = async <T>(path: string): Promise<ListOutcome<T>> => {
    const res = await send('GET', path)
    if (!(res instanceof Response)) return res
    return res.ok ? readOk<T[]>(res) : FAILED
  }

  const save = async <T>(method: string, path: string, input: unknown, messages: { invalid: string; conflict: string }): Promise<SaveOutcome<T>> => {
    const res = await send(method, path, input)
    if (!(res instanceof Response)) return res
    if (res.status === 400) {
      const { error, issues } = await readError(res)
      return { kind: 'invalid', message: error ?? messages.invalid, fields: Object.fromEntries((issues ?? []).map((i) => [i.path, i.message])) }
    }
    if (res.status === 409) return { kind: 'conflict', message: (await readError(res)).error ?? messages.conflict }
    return res.ok ? readOk<T>(res) : FAILED
  }

  const remove = async (path: string, conflict?: string): Promise<ParkRemoveOutcome> => {
    const res = await send('DELETE', path)
    if (!(res instanceof Response)) return res
    if (res.status === 409 && conflict) return { kind: 'conflict', message: (await readError(res)).error ?? conflict }
    return res.ok ? { kind: 'ok' } : FAILED
  }

  return {
    parks: {
      list: () => list<Park>('/api/parks'),
      create: (input) => save<Park>('POST', '/api/parks', input, PARK_MESSAGES),
      update: (id, input) => save<Park>('PUT', `/api/parks/${encodeURIComponent(id)}`, input, PARK_MESSAGES),
      remove: (id) => remove(`/api/parks/${encodeURIComponent(id)}`, 'Cannot delete a park that still has trails'),
    },
    trails: {
      list: () => list<Trail>('/api/trails'),
      create: (input) => save<Trail>('POST', '/api/trails', input, TRAIL_MESSAGES),
      update: (id, input) => save<Trail>('PUT', `/api/trails/${encodeURIComponent(id)}`, input, TRAIL_MESSAGES),
      // Without a conflict message, remove never returns a conflict.
      remove: (id) => remove(`/api/trails/${encodeURIComponent(id)}`) as Promise<RemoveOutcome>,
    },
  }
}
