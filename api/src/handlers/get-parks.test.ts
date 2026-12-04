import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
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
