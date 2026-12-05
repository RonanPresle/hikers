import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { ParkHasTrailsError, ParkNotFoundError } from '../db/client.ts'
import { createHandler } from './delete-park.ts'

const eventWith = (groups?: unknown, id?: string) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const expectRejected = async (event: APIGatewayProxyEventV2WithJWTAuthorizer, status: number, error: string) => {
  const deletePark = vi.fn()
  expect(await createHandler({ deletePark })(event)).toEqual(expectedJson(status, { error }))
  expect(deletePark).not.toHaveBeenCalled()
}

test('returns 204 for a hikers-editor caller', async () => {
  const deletePark = vi.fn().mockResolvedValue(undefined)
  const response = await createHandler({ deletePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1'))
  expect(response).toEqual({ statusCode: 204 })
  expect(deletePark).toHaveBeenCalledWith('p1')
})

test('returns 403 when cognito:groups claim is missing', () =>
  expectRejected(eventWith(undefined, 'p1'), 403, 'Forbidden'))

test('returns 403 for a hikers-viewer caller', () =>
  expectRejected(eventWith([HIKERS_VIEWER_GROUP], 'p1'), 403, 'Forbidden'))

test('returns 404 when id path parameter is missing', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP]), 404, 'Park not found'))

test('returns 404 when id path parameter is blank', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], '   '), 404, 'Park not found'))

test('returns 404 when deletePark throws ParkNotFoundError', async () => {
  const deletePark = vi.fn().mockRejectedValue(new ParkNotFoundError('missing'))
  const response = await createHandler({ deletePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1'))
  expect(response).toEqual(expectedJson(404, { error: 'Park not found' }))
})

test('returns 409 when deletePark throws ParkHasTrailsError', async () => {
  const deletePark = vi.fn().mockRejectedValue(new ParkHasTrailsError('has trails'))
  const response = await createHandler({ deletePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1'))
  expect(response).toEqual(expectedJson(409, { error: 'Cannot delete a park that still has trails' }))
})

test('returns 500 without leaking internals when deletePark throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const deletePark = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ deletePark })(eventWith([HIKERS_EDITOR_GROUP], 'p1'))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
