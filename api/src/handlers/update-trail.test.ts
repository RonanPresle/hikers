import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { ParkNotFoundError, TrailConflictError, TrailNotFoundError } from '../db/client.ts'
import { createHandler } from './update-trail.ts'

const validInput = { name: 'La Roche', parkId: '550e8400-e29b-41d4-a716-446655440000', lengthKm: 5.4, elevationGainM: 340 }
const validBody = JSON.stringify(validInput)
const updatedTrail = { id: 't1', ...validInput, parkName: 'Mont-Tremblant' }

const eventWith = (groups?: unknown, id?: string, body?: string, isBase64Encoded = false) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    body, isBase64Encoded,
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

test('returns 200 and updated trail for a hikers-editor caller', async () => {
  const updateTrail = vi.fn().mockResolvedValue(updatedTrail)
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', validBody))
  expect(response).toEqual(expectedJson(200, updatedTrail))
  expect(updateTrail).toHaveBeenCalledWith('t1', validInput)
})

test('returns 403 when cognito:groups claim is missing', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith(undefined, 't1', validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 403 for a hikers-viewer caller', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_VIEWER_GROUP], 't1', validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 404 when id path parameter is missing', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], undefined, validBody))
  expect(response).toEqual(expectedJson(404, { error: 'Trail not found' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 404 when id path parameter is blank', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], '   ', validBody))
  expect(response).toEqual(expectedJson(404, { error: 'Trail not found' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 400 when request body is missing', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 400 when request body is malformed JSON', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', '{not-json'))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('decodes base64-encoded request body', async () => {
  const updateTrail = vi.fn().mockResolvedValue(updatedTrail)
  const encoded = Buffer.from(validBody, 'utf8').toString('base64')
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', encoded, true))
  expect(response.statusCode).toBe(200)
  expect(updateTrail).toHaveBeenCalledWith('t1', validInput)
})

test('returns 400 with issues when trail payload is invalid', async () => {
  const updateTrail = vi.fn()
  const response = await createHandler({ updateTrail })(
    eventWith([HIKERS_EDITOR_GROUP], 't1', JSON.stringify({ name: '', parkId: 'bad', lengthKm: -1 })),
  )
  expect(response.statusCode).toBe(400)
  const payload = JSON.parse(response.body ?? 'null')
  expect(payload.error).toBe('Invalid trail')
  expect(payload.issues.map((i: { path: string }) => i.path)).toEqual(expect.arrayContaining(['name', 'parkId', 'lengthKm']))
  expect(updateTrail).not.toHaveBeenCalled()
})

test('returns 404 when updateTrail throws TrailNotFoundError', async () => {
  const updateTrail = vi.fn().mockRejectedValue(new TrailNotFoundError('missing'))
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', validBody))
  expect(response).toEqual(expectedJson(404, { error: 'Trail not found' }))
})

test('returns 400 with parkId issue when updateTrail throws ParkNotFoundError', async () => {
  const updateTrail = vi.fn().mockRejectedValue(new ParkNotFoundError('missing'))
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', validBody))
  expect(response).toEqual(expectedJson(400, { error: 'Park not found', issues: [{ path: 'parkId', message: 'Park does not exist' }] }))
})

test('returns 409 when updateTrail throws TrailConflictError', async () => {
  const updateTrail = vi.fn().mockRejectedValue(new TrailConflictError('duplicate'))
  const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', validBody))
  expect(response).toEqual(expectedJson(409, { error: 'A trail with this name already exists in this park' }))
})

test('returns 500 without leaking internals when updateTrail throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const updateTrail = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ updateTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1', validBody))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
