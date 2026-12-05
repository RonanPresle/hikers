import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { createHandler } from './get-parks.ts'

const eventWithGroups = (groups?: unknown) =>
  ({
    requestContext: {
      authorizer: {
        jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } },
      },
    },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

test('returns 200 and empty array when no parks exist', async () => {
  const listParks = vi.fn().mockResolvedValue([])
  const response = await createHandler({ listParks })(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response).toEqual({
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: '[]',
  })
})

test('returns 200 and populated parks list for a hikers-viewer caller', async () => {
  const parks = [
    { id: 'mont-tremblant', name: 'Mont-Tremblant' },
    { id: 'oka', name: 'Oka' },
  ]
  const listParks = vi.fn().mockResolvedValue(parks)
  const response = await createHandler({ listParks })(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(parks)
})

test('returns 403 when cognito:groups claim is missing', async () => {
  const listParks = vi.fn()
  const response = await createHandler({ listParks })(eventWithGroups())
  expect(response).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Forbidden' }),
  })
  expect(listParks).not.toHaveBeenCalled()
})

test('returns 403 for a caller in an unrelated group', async () => {
  const listParks = vi.fn()
  const response = await createHandler({ listParks })(eventWithGroups(['other-app-admin']))
  expect(response.statusCode).toBe(403)
  expect(JSON.parse(response.body ?? 'null')).toEqual({ error: 'Forbidden' })
  expect(listParks).not.toHaveBeenCalled()
})

test('returns 200 and parks list for a hikers-editor caller', async () => {
  const parks = [{ id: 'oka', name: 'Oka' }]
  const listParks = vi.fn().mockResolvedValue(parks)
  const response = await createHandler({ listParks })(eventWithGroups([HIKERS_EDITOR_GROUP]))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(parks)
})

test('returns 500 without leaking internals when listParks throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const listParks = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ listParks })(eventWithGroups([HIKERS_VIEWER_GROUP]))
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
