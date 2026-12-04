import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { ParkNotFoundError, TrailConflictError } from '../db/client.ts'
import { createHandler } from './create-trail.ts'

const validInput = { name: 'La Roche', parkId: '550e8400-e29b-41d4-a716-446655440000', lengthKm: 5.4, elevationGainM: 340 }
const validBody = JSON.stringify(validInput)
const createdTrail = { id: 't1', ...validInput, parkName: 'Mont-Tremblant' }

const eventWith = (groups?: unknown, body?: string, isBase64Encoded = false) =>
  ({
    body,
    isBase64Encoded,
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

test('returns 201 and created trail for a hikers-editor caller', async () => {
  const createTrail = vi.fn().mockResolvedValue(createdTrail)
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], validBody))
  expect(response).toEqual(expectedJson(201, createdTrail))
  expect(createTrail).toHaveBeenCalledWith(validInput)
})

test('returns 403 when cognito:groups claim is missing', async () => {
  const createTrail = vi.fn()
  const response = await createHandler({ createTrail })(eventWith(undefined, validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(createTrail).not.toHaveBeenCalled()
})

test('returns 403 for a hikers-viewer caller', async () => {
  const createTrail = vi.fn()
  const response = await createHandler({ createTrail })(eventWith([HIKERS_VIEWER_GROUP], validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(createTrail).not.toHaveBeenCalled()
})

test('returns 400 when request body is missing', async () => {
  const createTrail = vi.fn()
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP]))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(createTrail).not.toHaveBeenCalled()
})

test('returns 400 when request body is malformed JSON', async () => {
  const createTrail = vi.fn()
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], '{not-json'))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(createTrail).not.toHaveBeenCalled()
})

test('decodes base64-encoded request body', async () => {
  const createTrail = vi.fn().mockResolvedValue(createdTrail)
  const encoded = Buffer.from(validBody, 'utf8').toString('base64')
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], encoded, true))
  expect(response.statusCode).toBe(201)
  expect(createTrail).toHaveBeenCalledWith(validInput)
})

test('returns 400 with issues when trail payload is invalid', async () => {
  const createTrail = vi.fn()
  const response = await createHandler({ createTrail })(
    eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: '', parkId: 'bad', lengthKm: -1 })),
  )
  expect(response.statusCode).toBe(400)
  const payload = JSON.parse(response.body ?? 'null')
  expect(payload.error).toBe('Invalid trail')
  expect(payload.issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ path: 'name' }),
      expect.objectContaining({ path: 'parkId' }),
      expect.objectContaining({ path: 'lengthKm' }),
    ]),
  )
  expect(createTrail).not.toHaveBeenCalled()
})

test('returns 400 with parkId issue when createTrail throws ParkNotFoundError', async () => {
  const createTrail = vi.fn().mockRejectedValue(new ParkNotFoundError('missing'))
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], validBody))
  expect(response).toEqual(expectedJson(400, { error: 'Park not found', issues: [{ path: 'parkId', message: 'Park does not exist' }] }))
})

test('returns 409 when createTrail throws TrailConflictError', async () => {
  const createTrail = vi.fn().mockRejectedValue(new TrailConflictError('duplicate'))
  const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], validBody))
  expect(response).toEqual(expectedJson(409, { error: 'A trail with this name already exists in this park' }))
})

test('returns 500 without leaking internals when createTrail throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const createTrail = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ createTrail })(eventWith([HIKERS_EDITOR_GROUP], validBody))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
