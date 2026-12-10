import { expect, test, vi } from 'vitest'
import { createHikersApi, type HikersApi } from './hikersApi.ts'

const bic = { id: 'bic', name: 'Parc national du Bic' }
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })
const setup = (response: Response | Error = res(200, []), token: string | null = 'tok') => {
  const fetch = vi.fn<typeof globalThis.fetch>(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
  const deps = { getAccessToken: vi.fn(async () => token ?? undefined), onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn(), fetch }
  return { api: createHikersApi(deps), ...deps }
}

test('parks.list returns parks fetched with the access token', async () => {
  const { api, fetch } = setup(res(200, [bic]))
  expect(await api.parks.list()).toEqual({ kind: 'ok', value: [bic] })
  expect(fetch).toHaveBeenCalledWith('/api/parks', { method: 'GET', headers: { Authorization: 'Bearer tok' } })
})
test('reports session expired without calling the API when there is no access token', async () => {
  const { api, fetch, onSessionExpired } = setup(res(200, []), null)
  expect(await api.parks.list()).toEqual({ kind: 'interrupted' })
  expect(onSessionExpired).toHaveBeenCalledOnce(); expect(fetch).not.toHaveBeenCalled()
})
test('reports session expired on 401', async () => {
  const { api, onSessionExpired } = setup(res(401))
  expect(await api.parks.list()).toEqual({ kind: 'interrupted' })
  expect(onSessionExpired).toHaveBeenCalledOnce()
})
test('reports no access on 403 when reading', async () => {
  const { api, onNoAccess, onNotEditor } = setup(res(403))
  expect(await api.parks.list()).toEqual({ kind: 'interrupted' })
  expect(onNoAccess).toHaveBeenCalledOnce(); expect(onNotEditor).not.toHaveBeenCalled()
})
test.each([['a 500 response', res(500)], ['a rejected fetch', new Error('offline')]])('parks.list fails on %s', async (_label, response) => {
  expect(await setup(response).api.parks.list()).toEqual({ kind: 'failed' })
})
test('parks.create posts the park as JSON and returns the saved park', async () => {
  const { api, fetch } = setup(res(201, bic))
  expect(await api.parks.create({ name: bic.name })).toEqual({ kind: 'ok', value: bic })
  expect(fetch).toHaveBeenCalledWith('/api/parks', {
    method: 'POST', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: bic.name }),
  })
})
test('reports not an editor on 403 when writing', async () => {
  const { api, onNoAccess, onNotEditor } = setup(res(403))
  expect(await api.parks.create({ name: bic.name })).toEqual({ kind: 'interrupted' })
  expect(onNotEditor).toHaveBeenCalledOnce(); expect(onNoAccess).not.toHaveBeenCalled()
})
test.each([
  [
    { error: 'invalid_park', issues: [{ path: 'name', code: 'too_long', max: 200 }, { path: 'name', code: 'too_long' }, { path: 'x', code: 'new_rule' }] },
    { kind: 'invalid', error: 'invalid_park', issues: [{ path: 'name', code: 'too_long', max: 200 }, { path: 'name', code: 'unknown' }, { path: 'x', code: 'unknown' }] },
  ],
  [undefined, { kind: 'invalid', error: '', issues: [] }],
])('parks.create is invalid on 400 with body %j, keeping the codes it knows', async (body, outcome) => {
  expect(await setup(res(400, body)).api.parks.create({ name: '' })).toEqual(outcome)
})
test('parks.update puts the park to its encoded id', async () => {
  const { api, fetch } = setup(res(200, bic))
  expect(await api.parks.update('a/b', { name: bic.name })).toEqual({ kind: 'ok', value: bic })
  expect(fetch).toHaveBeenCalledWith('/api/parks/a%2Fb', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ name: bic.name }) }))
})
test('parks.remove deletes the park by encoded id', async () => {
  const { api, fetch } = setup(res(204))
  expect(await api.parks.remove('a/b')).toEqual({ kind: 'ok' })
  expect(fetch).toHaveBeenCalledWith('/api/parks/a%2Fb', { method: 'DELETE', headers: { Authorization: 'Bearer tok' } })
})
test.each([
  ['parks.create', (api: HikersApi) => api.parks.create({ name: bic.name })],
  ['parks.remove', (api: HikersApi) => api.parks.remove('bic')],
])('%s conflicts on 409', async (_label, call) => {
  expect(await call(setup(res(409, { error: 'park_name_taken' })).api)).toEqual({ kind: 'conflict', error: 'park_name_taken' })
})
const trail = { id: 'loop', name: 'Le Chemin du Nord', parkId: 'bic', parkName: bic.name, lengthKm: 3.2, elevationGainM: null }
const trailInput = { name: trail.name, parkId: 'bic', lengthKm: 3.2, elevationGainM: null }
test('trails use /api/trails', async () => {
  const listed = setup(res(200, [trail]))
  expect(await listed.api.trails.list()).toEqual({ kind: 'ok', value: [trail] })
  expect(listed.fetch).toHaveBeenCalledWith('/api/trails', expect.objectContaining({ method: 'GET' }))
  const created = setup(res(201, trail))
  expect(await created.api.trails.create(trailInput)).toEqual({ kind: 'ok', value: trail })
  expect(created.fetch).toHaveBeenCalledWith('/api/trails', expect.objectContaining({ method: 'POST' }))
  const updated = setup(res(400))
  expect(await updated.api.trails.update('a/b', trailInput)).toEqual({ kind: 'invalid', error: '', issues: [] })
  expect(updated.fetch).toHaveBeenCalledWith('/api/trails/a%2Fb', expect.objectContaining({ method: 'PUT' }))
  expect(await setup(res(409)).api.trails.create(trailInput)).toEqual({ kind: 'conflict', error: '' })
})
test.each([[204, { kind: 'ok' }], [409, { kind: 'failed' }]])('trails.remove on %i', async (status, outcome) => {
  const { api, fetch } = setup(res(status))
  expect(await api.trails.remove('a/b')).toEqual(outcome)
  expect(fetch).toHaveBeenCalledWith('/api/trails/a%2Fb', expect.objectContaining({ method: 'DELETE' }))
})
test.each([
  ['a park without a name', () => setup(res(200, [{ id: 'bic' }])).api.parks.list()],
  ['a saved trail with a text length', () => setup(res(201, { ...trail, lengthKm: '3.2' })).api.trails.create(trailInput)],
])('fails when the API returns %s', async (_label, call) => {
  expect(await call()).toEqual({ kind: 'failed' })
})
test('ignores a malformed error body', async () => {
  expect(await setup(res(400, { error: 42, issues: 'name' })).api.parks.create({ name: '' })).toEqual({ kind: 'invalid', error: '', issues: [] })
  expect(await setup(res(409, ['taken'])).api.parks.remove('bic')).toEqual({ kind: 'conflict', error: '' })
})
test('hikers.list returns the Hikers in the order the API lists them', async () => {
  const ronan = { id: 'h1', name: 'Ronan', occasional: false, hikeCount: 0, linked: true, mine: true }
  const zoe = { id: 'h2', name: 'Zoé', occasional: true, hikeCount: 2, linked: false, mine: false }
  const { api, fetch } = setup(res(200, [ronan, zoe]))
  expect(await api.hikers.list()).toEqual({ kind: 'ok', value: [ronan, zoe] })
  expect(fetch).toHaveBeenCalledWith('/api/hikers', { method: 'GET', headers: { Authorization: 'Bearer tok' } })
})
test('hikers.list fails on a Hiker it cannot read', async () => {
  expect(await setup(res(200, [{ id: 'h1', name: 'Ronan' }])).api.hikers.list()).toEqual({ kind: 'failed' })
})
test('hikers.create posts the name as JSON and returns the new Hiker', async () => {
  const zoe = { id: 'h2', name: 'Zoé', occasional: false, hikeCount: 0, linked: false, mine: false }
  const { api, fetch } = setup(res(201, zoe))
  expect(await api.hikers.create({ name: 'Zoé' })).toEqual({ kind: 'ok', value: zoe })
  expect(fetch).toHaveBeenCalledWith('/api/hikers', {
    method: 'POST', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Zoé' }),
  })
})
test('hikers.create is a conflict when the name is taken', async () => {
  expect(await setup(res(409, { error: 'hiker_name_taken' })).api.hikers.create({ name: 'zoe' })).toEqual({ kind: 'conflict', error: 'hiker_name_taken' })
})
test('hikers.remove deletes the Hiker', async () => {
  const { api, fetch } = setup(res(204))
  expect(await api.hikers.remove('h 1')).toEqual({ kind: 'ok' })
  expect(fetch).toHaveBeenCalledWith('/api/hikers/h%201', { method: 'DELETE', headers: { Authorization: 'Bearer tok' } })
})
test('hikers.remove is refused with the count of Hikes the Hiker is on', async () => {
  expect(await setup(res(409, { error: 'hiker_on_hikes', hikeCount: 3 })).api.hikers.remove('h1')).toEqual({ kind: 'on_hikes', hikeCount: 3 })
})
test('hikers.remove is refused with the API code when the Hiker is gone or changed meanwhile', async () => {
  expect(await setup(res(404, { error: 'hiker_not_found' })).api.hikers.remove('h1')).toEqual({ kind: 'conflict', error: 'hiker_not_found' })
  expect(await setup(res(409, { error: 'hiker_changed' })).api.hikers.remove('h1')).toEqual({ kind: 'conflict', error: 'hiker_changed' })
})
test('a save is refused with the API code when what it changes is gone', async () => {
  expect(await setup(res(404, { error: 'park_not_found' })).api.parks.update('bic', { name: bic.name })).toEqual({ kind: 'conflict', error: 'park_not_found' })
})
test('hikers.remove fails on an on-Hikes refusal without its count', async () => {
  expect(await setup(res(409, { error: 'hiker_on_hikes' })).api.hikers.remove('h1')).toEqual({ kind: 'failed' })
})
test('hikers.rename puts the new name as JSON and returns the renamed Hiker', async () => {
  const lea = { id: 'h 1', name: 'Léa', occasional: true, hikeCount: 2, linked: false, mine: false }
  const { api, fetch } = setup(res(200, lea))
  expect(await api.hikers.rename('h 1', { name: 'Léa' })).toEqual({ kind: 'ok', value: lea })
  expect(fetch).toHaveBeenCalledWith('/api/hikers/h%201', {
    method: 'PUT', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Léa' }),
  })
})
test('hikers.rename is a conflict when the name is taken', async () => {
  expect(await setup(res(409, { error: 'hiker_name_taken' })).api.hikers.rename('h1', { name: 'zoe' })).toEqual({ kind: 'conflict', error: 'hiker_name_taken' })
})
test('hikers.setOccasional puts the flag as JSON and returns the updated Hiker', async () => {
  const lea = { id: 'h 1', name: 'Léa', occasional: true, hikeCount: 2, linked: false, mine: false }
  const { api, fetch } = setup(res(200, lea))
  expect(await api.hikers.setOccasional('h 1', true)).toEqual({ kind: 'ok', value: lea })
  expect(fetch).toHaveBeenCalledWith('/api/hikers/h%201/occasional', {
    method: 'PUT', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ occasional: true }),
  })
})
test('hikers.claim posts with no body and returns the claimed Hiker as the caller\'s', async () => {
  const lea = { id: 'h 1', name: 'Léa', occasional: false, hikeCount: 0, linked: true, mine: true }
  const { api, fetch } = setup(res(200, lea))
  expect(await api.hikers.claim('h 1')).toEqual({ kind: 'ok', value: lea })
  expect(fetch).toHaveBeenCalledWith('/api/hikers/h%201/claim', { method: 'POST', headers: { Authorization: 'Bearer tok' } })
})
test('hikers.claim reads a refused claim as a conflict with its code', async () => {
  expect(await setup(res(409, { error: 'hiker_already_claimed' })).api.hikers.claim('h1')).toEqual({ kind: 'conflict', error: 'hiker_already_claimed' })
})
test('hikers.unlink deletes the claim with no body and returns the Hiker, now linked to no one', async () => {
  const lea = { id: 'h 1', name: 'Léa', occasional: false, hikeCount: 0, linked: false, mine: false }
  const { api, fetch } = setup(res(200, lea))
  expect(await api.hikers.unlink('h 1')).toEqual({ kind: 'ok', value: lea })
  expect(fetch).toHaveBeenCalledWith('/api/hikers/h%201/claim', { method: 'DELETE', headers: { Authorization: 'Bearer tok' } })
})
test('hikers.unlink reads an unlink racing a change of the link as a conflict with its code', async () => {
  expect(await setup(res(409, { error: 'hiker_link_changed' })).api.hikers.unlink('h1')).toEqual({ kind: 'conflict', error: 'hiker_link_changed' })
})
test('hikers.setOccasional is refused with the API code on a missing Hiker', async () => {
  expect(await setup(res(404, { error: 'hiker_not_found' })).api.hikers.setOccasional('h1', false)).toEqual({ kind: 'conflict', error: 'hiker_not_found' })
})
