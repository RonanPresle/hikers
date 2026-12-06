import type { Park, ParkInput } from '../types/park.ts'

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
}

const INTERRUPTED: Interrupted = { kind: 'interrupted' }
const FAILED: Failed = { kind: 'failed' }

type ErrorBody = { error?: string; issues?: Array<{ path: string; message: string }> }
const readError = async (res: Response): Promise<ErrorBody> => (await res.json().catch(() => ({}))) as ErrorBody

const PARK_MESSAGES = { invalid: 'Invalid park', conflict: 'A park with this name already exists' }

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

  return {
    parks: {
      list: async () => {
        const res = await send('GET', '/api/parks')
        if (!(res instanceof Response)) return res
        return res.ok ? readOk<Park[]>(res) : FAILED
      },
      create: (input) => save<Park>('POST', '/api/parks', input, PARK_MESSAGES),
      update: (id, input) => save<Park>('PUT', `/api/parks/${encodeURIComponent(id)}`, input, PARK_MESSAGES),
      remove: async (id) => {
        const res = await send('DELETE', `/api/parks/${encodeURIComponent(id)}`)
        if (!(res instanceof Response)) return res
        if (res.status === 409) return { kind: 'conflict', message: (await readError(res)).error ?? 'Cannot delete a park that still has trails' }
        return res.ok ? { kind: 'ok' } : FAILED
      },
    },
  }
}
