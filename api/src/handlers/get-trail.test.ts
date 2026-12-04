import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { createHandler } from './get-trail.ts'

const eventWith = (groups?: unknown, id?: string) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    requestContext: {
      authorizer: {
        jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } },
      },
    },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const sampleTrail = {
  id: 't1',
  name: 'La Roche',
  parkId: 'mont-tremblant',
  parkName: 'Mont-Tremblant',
  lengthKm: 5.4,
  elevationGainM: 340,
}

test('returns 200 and trail for a hikers-viewer caller', async () => {
  const getTrail = vi.fn().mockResolvedValue(sampleTrail)
  const response = await createHandler({ getTrail })(eventWith([HIKERS_VIEWER_GROUP], 't1'))
  expect(response).toEqual({
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(sampleTrail),
  })
  expect(getTrail).toHaveBeenCalledWith('t1')
})

test('returns 403 when cognito:groups claim is missing', async () => {
  const getTrail = vi.fn()
  const response = await createHandler({ getTrail })(eventWith(undefined, 't1'))
  expect(response).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Forbidden' }),
  })
  expect(getTrail).not.toHaveBeenCalled()
})

test('returns 403 for a caller in an unrelated group', async () => {
  const getTrail = vi.fn()
  const response = await createHandler({ getTrail })(eventWith(['other-app-admin'], 't1'))
  expect(response.statusCode).toBe(403)
  expect(JSON.parse(response.body ?? 'null')).toEqual({ error: 'Forbidden' })
  expect(getTrail).not.toHaveBeenCalled()
})

test('returns 200 and trail for a hikers-editor caller', async () => {
  const getTrail = vi.fn().mockResolvedValue(sampleTrail)
  const response = await createHandler({ getTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(sampleTrail)
})

test('returns 404 when trail does not exist', async () => {
  const getTrail = vi.fn().mockResolvedValue(null)
  const response = await createHandler({ getTrail })(eventWith([HIKERS_VIEWER_GROUP], 'missing'))
  expect(response).toEqual({
    statusCode: 404,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Trail not found' }),
  })
  expect(getTrail).toHaveBeenCalledWith('missing')
})

test('returns 404 without calling getTrail when id path parameter is missing', async () => {
  const getTrail = vi.fn()
  const response = await createHandler({ getTrail })(eventWith([HIKERS_VIEWER_GROUP]))
  expect(response).toEqual({
    statusCode: 404,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Trail not found' }),
  })
  expect(getTrail).not.toHaveBeenCalled()
})

test('returns 404 without calling getTrail when id path parameter is blank', async () => {
  const getTrail = vi.fn()
  const response = await createHandler({ getTrail })(eventWith([HIKERS_VIEWER_GROUP], '   '))
  expect(response.statusCode).toBe(404)
  expect(JSON.parse(response.body ?? 'null')).toEqual({ error: 'Trail not found' })
  expect(getTrail).not.toHaveBeenCalled()
})

test('returns 500 without leaking internals when getTrail throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const getTrail = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ getTrail })(eventWith([HIKERS_VIEWER_GROUP], 't1'))
    expect(response).toEqual({
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'Internal server error' }),
    })
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
