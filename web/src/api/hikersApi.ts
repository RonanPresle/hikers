import type { Park } from '../types/park.ts'

export type Ok<T> = { kind: 'ok'; value: T }
export type Failed = { kind: 'failed' }
export type ListOutcome<T> = Ok<T[]> | Failed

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

export function createHikersApi(deps: HikersApiDeps): HikersApi {
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init))

  const send = async (method: string, path: string) => {
    const token = await deps.getAccessToken()
    return doFetch(path, { method, headers: { Authorization: `Bearer ${token}` } })
  }

  return {
    parks: {
      list: async () => ({ kind: 'ok', value: (await (await send('GET', '/api/parks')).json()) as Park[] }),
    },
  }
}
