import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test } from 'vitest'
import { HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { trails } from '../data/trails.ts'
import { handler } from './get-trails.ts'

const eventWithGroups = (groups?: unknown) =>
  ({
    requestContext: {
      authorizer: {
        jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } },
      },
    },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

test('responds with status 200 for a hikers-viewer caller', async () => {
  const response = await handler(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response.statusCode).toBe(200)
})

test('responds with a JSON content type', async () => {
  const response = await handler(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(response.headers?.['content-type']).toBe('application/json')
})

test('responds with the trail list as the JSON body', async () => {
  const response = await handler(eventWithGroups([HIKERS_VIEWER_GROUP]))
  expect(JSON.parse(response.body ?? 'null')).toEqual(trails)
})

test('responds with 403 when cognito:groups claim is missing', async () => {
  const response = await handler(eventWithGroups())
  expect(response).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Forbidden' }),
  })
})

test('responds with 403 for a caller in an unrelated group', async () => {
  const response = await handler(eventWithGroups(['other-app-admin']))
  expect(response.statusCode).toBe(403)
  expect(JSON.parse(response.body ?? 'null')).toEqual({ error: 'Forbidden' })
})

test('responds with 200 and trails for a hikers-editor caller', async () => {
  const response = await handler(eventWithGroups('[hikers-editor]'))
  expect(response.statusCode).toBe(200)
  expect(JSON.parse(response.body ?? 'null')).toEqual(trails)
})
