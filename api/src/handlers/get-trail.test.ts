import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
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
