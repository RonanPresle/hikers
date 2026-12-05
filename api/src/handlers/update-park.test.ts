import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { ParkConflictError, ParkNotFoundError } from '../db/client.ts'
import { createHandler } from './update-park.ts'

const validInput = { name: 'Mont-Tremblant' }
const validBody = JSON.stringify(validInput)
const updatedPark = { id: 'p1', ...validInput }

const eventWith = (groups?: unknown, id?: string, body?: string, isBase64Encoded = false) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    body, isBase64Encoded,
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const expectRejected = async (event: APIGatewayProxyEventV2WithJWTAuthorizer, status: number, error: string) => {
  const updatePark = vi.fn()
  expect(await createHandler({ updatePark })(event)).toEqual(expectedJson(status, { error }))
  expect(updatePark).not.toHaveBeenCalled()
}

test('returns 200 and updated park for a hikers-editor caller', async () => {
  const updatePark = vi.fn().mockResolvedValue(updatedPark)
  const response = await createHandler({ updatePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1', validBody))
  expect(response).toEqual(expectedJson(200, updatedPark))
  expect(updatePark).toHaveBeenCalledWith('p1', validInput)
})

test('returns 403 when cognito:groups claim is missing', () =>
  expectRejected(eventWith(undefined, 'p1', validBody), 403, 'Forbidden'))

test('returns 403 for a hikers-viewer caller', () =>
  expectRejected(eventWith([HIKERS_VIEWER_GROUP], 'p1', validBody), 403, 'Forbidden'))

test('returns 404 when id path parameter is missing', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], undefined, validBody), 404, 'Park not found'))

test('returns 404 when id path parameter is blank', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], '   ', validBody), 404, 'Park not found'))

test('returns 400 when request body is missing', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], 'p1'), 400, 'Invalid JSON body'))

test('returns 400 when request body is malformed JSON', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], 'p1', '{not-json'), 400, 'Invalid JSON body'))

test('decodes base64-encoded request body', async () => {
  const updatePark = vi.fn().mockResolvedValue(updatedPark)
  const encoded = Buffer.from(validBody, 'utf8').toString('base64')
  const response = await createHandler({ updatePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1', encoded, true))
  expect(response.statusCode).toBe(200)
  expect(updatePark).toHaveBeenCalledWith('p1', validInput)
})

test('returns 400 with issues when park payload is invalid', async () => {
  const updatePark = vi.fn()
  const response = await createHandler({ updatePark })(
    eventWith([HIKERS_EDITOR_GROUP], 'p1', JSON.stringify({ name: '' })),
  )
  expect(response.statusCode).toBe(400)
  const payload = JSON.parse(response.body ?? 'null')
  expect(payload.error).toBe('Invalid park')
  expect(payload.issues.map((i: { path: string }) => i.path)).toEqual(['name'])
  expect(updatePark).not.toHaveBeenCalled()
})

test('returns 404 when updatePark throws ParkNotFoundError', async () => {
  const updatePark = vi.fn().mockRejectedValue(new ParkNotFoundError('missing'))
  const response = await createHandler({ updatePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1', validBody))
  expect(response).toEqual(expectedJson(404, { error: 'Park not found' }))
})

test('returns 409 when updatePark throws ParkConflictError', async () => {
  const updatePark = vi.fn().mockRejectedValue(new ParkConflictError('duplicate'))
  const response = await createHandler({ updatePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1', validBody))
  expect(response).toEqual(expectedJson(409, { error: 'A park with this name already exists' }))
})

test('returns 500 without leaking internals when updatePark throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const updatePark = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ updatePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1', validBody))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
