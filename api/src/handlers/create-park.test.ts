import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { ParkConflictError } from '../db/client.ts'
import { createHandler } from './create-park.ts'

const validInput = { name: 'Mont-Tremblant' }
const validBody = JSON.stringify(validInput)
const createdPark = { id: 'p1', ...validInput }

const eventWith = (groups?: unknown, body?: string, isBase64Encoded = false) =>
  ({
    body, isBase64Encoded,
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

test('returns 201 and created park for a hikers-editor caller', async () => {
  const createPark = vi.fn().mockResolvedValue(createdPark)
  const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP], validBody))
  expect(response).toEqual(expectedJson(201, createdPark))
  expect(createPark).toHaveBeenCalledWith(validInput)
})

test('returns 403 when cognito:groups claim is missing', async () => {
  const createPark = vi.fn()
  const response = await createHandler({ createPark })(eventWith(undefined, validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(createPark).not.toHaveBeenCalled()
})

test('returns 403 for a hikers-viewer caller', async () => {
  const createPark = vi.fn()
  const response = await createHandler({ createPark })(eventWith([HIKERS_VIEWER_GROUP], validBody))
  expect(response).toEqual(expectedJson(403, { error: 'Forbidden' }))
  expect(createPark).not.toHaveBeenCalled()
})

test('returns 400 when request body is missing', async () => {
  const createPark = vi.fn()
  const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP]))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(createPark).not.toHaveBeenCalled()
})

test('returns 400 when request body is malformed JSON', async () => {
  const createPark = vi.fn()
  const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP], '{not-json'))
  expect(response).toEqual(expectedJson(400, { error: 'Invalid JSON body' }))
  expect(createPark).not.toHaveBeenCalled()
})

test('decodes base64-encoded request body', async () => {
  const createPark = vi.fn().mockResolvedValue(createdPark)
  const encoded = Buffer.from(validBody, 'utf8').toString('base64')
  const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP], encoded, true))
  expect(response.statusCode).toBe(201)
  expect(createPark).toHaveBeenCalledWith(validInput)
})

test('returns 400 with issues when park payload is invalid', async () => {
  const createPark = vi.fn()
  const response = await createHandler({ createPark })(
    eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: '' })),
  )
  expect(response.statusCode).toBe(400)
  const payload = JSON.parse(response.body ?? 'null')
  expect(payload.error).toBe('Invalid park')
  expect(payload.issues.map((i: { path: string }) => i.path)).toEqual(['name'])
  expect(createPark).not.toHaveBeenCalled()
})

test('returns 409 when createPark throws ParkConflictError', async () => {
  const createPark = vi.fn().mockRejectedValue(new ParkConflictError('duplicate'))
  const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP], validBody))
  expect(response).toEqual(expectedJson(409, { error: 'A park with this name already exists' }))
})

test('returns 500 without leaking internals when createPark throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const createPark = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ createPark })(eventWith([HIKERS_EDITOR_GROUP], validBody))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
