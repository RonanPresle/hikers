import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { createHandler } from './get-trails.ts'

const eventWithGroups = (groups?: unknown) =>
  ({
    requestContext: {
      authorizer: {
        jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } },
      },
    },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const sampleTrails = [
  { id: 't1', name: 'La Roche', parkId: 'mont-tremblant', parkName: 'Mont-Tremblant', lengthKm: 5.4, elevationGainM: 340 },
]

test('returns 200 and empty array when no trails exist', async () => {
  const listTrails = vi.fn().mockResolvedValue([])
  const response = await createHandler({ listTrails })(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response).toEqual({
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: '[]',
  })
})

test('returns 200 and populated trail list for a hikers-viewer caller', async () => {
  const listTrails = vi.fn().mockResolvedValue(sampleTrails)
  const response = await createHandler({ listTrails })(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(sampleTrails)
})

test('responds with 403 when cognito:groups claim is missing', async () => {
  const listTrails = vi.fn()
  const response = await createHandler({ listTrails })(eventWithGroups())
  expect(response).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Forbidden' }),
  })
  expect(listTrails).not.toHaveBeenCalled()
})

test('responds with 403 for a caller in an unrelated group', async () => {
  const listTrails = vi.fn()
  const response = await createHandler({ listTrails })(eventWithGroups(['other-app-admin']))
  expect(response.statusCode).toBe(403)
  expect(JSON.parse(response.body ?? 'null')).toEqual({ error: 'Forbidden' })
  expect(listTrails).not.toHaveBeenCalled()
})

test('responds with 200 and trails for a hikers-editor caller', async () => {
  const listTrails = vi.fn().mockResolvedValue(sampleTrails)
  const response = await createHandler({ listTrails })(eventWithGroups([HIKERS_EDITOR_GROUP]))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(sampleTrails)
})

test('returns 500 without leaking internals when listTrails throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const listTrails = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ listTrails })(eventWithGroups([HIKERS_VIEWER_GROUP]))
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
