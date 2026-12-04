import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { createHandler } from './delete-trail.ts'

const eventWith = (groups?: unknown, id?: string) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

test('returns 204 for a hikers-editor caller', async () => {
  const deleteTrail = vi.fn().mockResolvedValue(undefined)
  const response = await createHandler({ deleteTrail })(eventWith([HIKERS_EDITOR_GROUP], 't1'))
  expect(response).toEqual({ statusCode: 204 })
  expect(deleteTrail).toHaveBeenCalledWith('t1')
})
