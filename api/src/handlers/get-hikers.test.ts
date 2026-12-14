import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { createHandler } from './get-hikers.ts'

const eventWith = (claims: Record<string, unknown>) =>
  ({ requestContext: { authorizer: { jwt: { claims } } } }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const hikers = [{ id: 'h1', name: 'Ronan', occasional: false, hikeCount: 0, linked: true, mine: true }]

test.each([HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])('lists the Hikers as seen by a %s caller', async (group) => {
  const listHikers = vi.fn().mockResolvedValue(hikers)
  const response = await createHandler({ listHikers })(eventWith({ 'cognito:groups': [group], sub: 'sub-me' }))
  expect(response).toEqual({
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(hikers),
  })
  expect(listHikers).toHaveBeenCalledWith('sub-me')
})

test('lists the Hikers for a caller whose token has no account', async () => {
  const listHikers = vi.fn().mockResolvedValue([])
  const response = await createHandler({ listHikers })(eventWith({ 'cognito:groups': [HIKERS_VIEWER_GROUP] }))
  expect(response.statusCode).toBe(200)
  expect(listHikers).toHaveBeenCalledWith(null)
})

test('returns 403 to a caller who is neither a Viewer nor an Editor', async () => {
  const listHikers = vi.fn()
  const response = await createHandler({ listHikers })(eventWith({ 'cognito:groups': ['other-app-admin'], sub: 's' }))
  expect(response).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'forbidden' }),
  })
  expect(listHikers).not.toHaveBeenCalled()
})

test('returns 500 without leaking internals when listHikers throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const listHikers = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ listHikers })(eventWith({ 'cognito:groups': [HIKERS_VIEWER_GROUP] }))
    expect(response).toEqual({
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'internal_error' }),
    })
  } finally {
    errSpy.mockRestore()
  }
})
