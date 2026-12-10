import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { createHandler, type GetMyHikerDeps } from './get-my-hiker.ts'

const eventWith = (claims: Record<string, unknown>) =>
  ({ requestContext: { authorizer: { jwt: { claims } } } }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer
const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const mine = { id: 'h1', name: 'Ronan', occasional: false, hikeCount: 0, linked: true, mine: true }
const fakeGet = () => vi.fn<GetMyHikerDeps['getMyHiker']>()

test.each([HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])('returns the Hiker of a %s caller', async (group) => {
  const getMyHiker = fakeGet().mockResolvedValue(mine)
  expect(await createHandler({ getMyHiker })(eventWith({ 'cognito:groups': [group], sub: 'sub-me' }))).toEqual(expectedJson(200, mine))
  expect(getMyHiker).toHaveBeenCalledWith('sub-me')
})

test('answers null, not an error, for a caller with no Hiker or whose token has no account', async () => {
  const getMyHiker = fakeGet().mockResolvedValue(null)
  expect(await createHandler({ getMyHiker })(eventWith({ 'cognito:groups': [HIKERS_VIEWER_GROUP], sub: 's' }))).toEqual(expectedJson(200, null))
  expect(await createHandler({ getMyHiker })(eventWith({ 'cognito:groups': [HIKERS_VIEWER_GROUP] }))).toEqual(expectedJson(200, null))
  expect(getMyHiker).toHaveBeenCalledTimes(1)
})

test('returns 403 to a caller who is neither a Viewer nor an Editor', async () => {
  const getMyHiker = fakeGet()
  expect(await createHandler({ getMyHiker })(eventWith({ 'cognito:groups': ['other'], sub: 's' }))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(getMyHiker).not.toHaveBeenCalled()
})

test('returns 500 without leaking internals when getMyHiker throws', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const getMyHiker = fakeGet().mockRejectedValue(new Error('DynamoDB details'))
    expect(await createHandler({ getMyHiker })(eventWith({ 'cognito:groups': [HIKERS_VIEWER_GROUP], sub: 's' }))).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
