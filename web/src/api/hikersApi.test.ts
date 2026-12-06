import { expect, test, vi } from 'vitest'
import { createHikersApi } from './hikersApi.ts'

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
  [{ error: 'Bad park', issues: [{ path: 'name', message: 'Too long' }] }, { kind: 'invalid', message: 'Bad park', fields: { name: 'Too long' } }],
  [undefined, { kind: 'invalid', message: 'Invalid park', fields: {} }],
])('parks.create is invalid on 400 with body %j', async (body, outcome) => {
  expect(await setup(res(400, body)).api.parks.create({ name: '' })).toEqual(outcome)
})
test.each([
  [{ error: 'Name taken' }, 'Name taken'],
  [undefined, 'A park with this name already exists'],
])('parks.create conflicts on 409 with body %j', async (body, message) => {
  expect(await setup(res(409, body)).api.parks.create({ name: bic.name })).toEqual({ kind: 'conflict', message })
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
  [{ error: 'Park has 2 trails' }, 'Park has 2 trails'],
  [undefined, 'Cannot delete a park that still has trails'],
])('parks.remove conflicts on 409 with body %j', async (body, message) => {
  expect(await setup(res(409, body)).api.parks.remove('bic')).toEqual({ kind: 'conflict', message })
})
const trail = { id: 'loop', name: 'Le Chemin du Nord', parkId: 'bic', parkName: bic.name, lengthKm: 3.2, elevationGainM: null }
const trailInput = { name: trail.name, parkId: 'bic', lengthKm: 3.2, elevationGainM: null }
test('trails use /api/trails with trail messages', async () => {
  const listed = setup(res(200, [trail]))
  expect(await listed.api.trails.list()).toEqual({ kind: 'ok', value: [trail] })
  expect(listed.fetch).toHaveBeenCalledWith('/api/trails', expect.objectContaining({ method: 'GET' }))
  const created = setup(res(201, trail))
  expect(await created.api.trails.create(trailInput)).toEqual({ kind: 'ok', value: trail })
  expect(created.fetch).toHaveBeenCalledWith('/api/trails', expect.objectContaining({ method: 'POST' }))
  const updated = setup(res(400))
  expect(await updated.api.trails.update('a/b', trailInput)).toEqual({ kind: 'invalid', message: 'Invalid trail', fields: {} })
  expect(updated.fetch).toHaveBeenCalledWith('/api/trails/a%2Fb', expect.objectContaining({ method: 'PUT' }))
  expect(await setup(res(409)).api.trails.create(trailInput)).toEqual({ kind: 'conflict', message: 'A trail with this name already exists in this park' })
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
test('falls back to default messages when the error body is malformed', async () => {
  expect(await setup(res(400, { error: 42, issues: 'name' })).api.parks.create({ name: '' })).toEqual({ kind: 'invalid', message: 'Invalid park', fields: {} })
  expect(await setup(res(409, ['taken'])).api.parks.remove('bic')).toEqual({ kind: 'conflict', message: 'Cannot delete a park that still has trails' })
})
