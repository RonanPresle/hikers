import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { TrailNotFoundError } from '../db/client.ts'
import { createHandler } from './delete-trail.ts'

const eventWith = (groups?: unknown, id?: string) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const expectRejected = async (event: APIGatewayProxyEventV2WithJWTAuthorizer, status: number, error: string) => {
  const deleteTrail = vi.fn()
  expect(await createHandler({ deleteTrail })(event)).toEqual(expectedJson(status, { error }))
  expect(deleteTrail).not.toHaveBeenCalled()
}

test('returns 204 for a hikers-editor caller', async () => {
  const deleteTrail = vi.fn().mockResolvedValue(undefined)
  const response = await createHandler({ deleteTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
  expect(response).toEqual({ statusCode: 204 })
  expect(deleteTrail).toHaveBeenCalledWith('t1')
})

test('returns 403 when cognito:groups claim is missing', () =>
  expectRejected(eventWith(undefined, 't1'), 403, 'Forbidden'))

test('returns 403 for a hikers-viewer caller', () =>
  expectRejected(eventWith([HIKERS_VIEWER_GROUP], 't1'), 403, 'Forbidden'))

test('returns 404 when id path parameter is missing', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP]), 404, 'Trail not found'))

test('returns 404 when id path parameter is blank', () =>
  expectRejected(eventWith([HIKERS_EDITOR_GROUP], '   '), 404, 'Trail not found'))

test('returns 404 when deleteTrail throws TrailNotFoundError', async () => {
  const deleteTrail = vi.fn().mockRejectedValue(new TrailNotFoundError('missing'))
  const response = await createHandler({ deleteTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
  expect(response).toEqual(expectedJson(404, { error: 'Trail not found' }))
})

test('returns 500 without leaking internals when deleteTrail throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const deleteTrail = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ deleteTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
    expect(response).toEqual(expectedJson(500, { error: 'Internal server error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
