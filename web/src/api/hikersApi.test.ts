import { expect, test, vi } from 'vitest'
import { createHikersApi } from './hikersApi.ts'

const bic = { id: 'bic', name: 'Parc national du Bic' }
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })
const setup = (response: Response | Error = res(200, []), token: string | undefined = 'tok') => {
  const fetch = vi.fn<typeof globalThis.fetch>(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
  const deps = { getAccessToken: vi.fn(async () => token), onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn(), fetch }
  return { api: createHikersApi(deps), ...deps }
}

test('parks.list returns parks fetched with the access token', async () => {
  const { api, fetch } = setup(res(200, [bic]))
  expect(await api.parks.list()).toEqual({ kind: 'ok', value: [bic] })
  expect(fetch).toHaveBeenCalledWith('/api/parks', { method: 'GET', headers: { Authorization: 'Bearer tok' } })
})
