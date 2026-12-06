import type { Park } from '../types/park.ts'

export type Ok<T> = { kind: 'ok'; value: T }
export type Failed = { kind: 'failed' }
/** Access changed mid-call and AuthGate has already been told: the caller just stops. */
export type Interrupted = { kind: 'interrupted' }
export type ListOutcome<T> = Ok<T[]> | Failed | Interrupted

export type HikersApiDeps = {
  getAccessToken: () => Promise<string | undefined>
  onSessionExpired: () => void
  onNoAccess: () => void
  onNotEditor: () => void
  fetch?: typeof fetch
}

export type HikersApi = {
  parks: { list: () => Promise<ListOutcome<Park>> }
}

const INTERRUPTED: Interrupted = { kind: 'interrupted' }
const FAILED: Failed = { kind: 'failed' }

export function createHikersApi(deps: HikersApiDeps): HikersApi {
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init))

  const send = async (method: string, path: string): Promise<Response | Interrupted | Failed> => {
    try {
      const token = await deps.getAccessToken()
      if (!token) { deps.onSessionExpired(); return INTERRUPTED }
      const res = await doFetch(path, { method, headers: { Authorization: `Bearer ${token}` } })
      if (res.status === 401) { deps.onSessionExpired(); return INTERRUPTED }
      if (res.status === 403) { deps.onNoAccess(); return INTERRUPTED }
      return res
    } catch { return FAILED }
  }

  const readOk = async <T>(res: Response): Promise<Ok<T> | Failed> => {
    try { return { kind: 'ok', value: (await res.json()) as T } } catch { return FAILED }
  }

  return {
    parks: {
      list: async () => {
        const res = await send('GET', '/api/parks')
        if (!(res instanceof Response)) return res
        return res.ok ? readOk<Park[]>(res) : FAILED
      },
    },
  }
}
