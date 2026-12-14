import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerLinkChangedError, HikerNotFoundError } from '../db/client.ts'
import { createHandler, type UnlinkHikerDeps } from './unlink-hiker.ts'

const eventWith = (groups: string[], id = 'h1') =>
  ({
    pathParameters: { id },
    requestContext: { authorizer: { jwt: { claims: { 'cognito:groups': groups, sub: 'sub-me' } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const unlinked = { id: 'h1', name: 'Zoé', occasional: false, hikeCount: 0, linked: false, mine: false }
const fakeUnlink = () => vi.fn<UnlinkHikerDeps['unlinkHiker']>()
const respond = (unlinkHiker: UnlinkHikerDeps['unlinkHiker'], event = eventWith([HIKERS_EDITOR_GROUP])) =>
  createHandler({ unlinkHiker })(event)

test('an Editor unlinks any Hiker: 200 with the Hiker, now linked to no one', async () => {
  const unlinkHiker = fakeUnlink().mockResolvedValue(unlinked)
  expect(await respond(unlinkHiker)).toEqual(expectedJson(200, unlinked))
  expect(unlinkHiker).toHaveBeenCalledWith('h1')
})

test('a Viewer is refused as Not an Editor, and nothing is unlinked', async () => {
  const unlinkHiker = fakeUnlink()
  expect(await respond(unlinkHiker, eventWith([HIKERS_VIEWER_GROUP]))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(unlinkHiker).not.toHaveBeenCalled()
})

test.each([
  ['an unlink racing a change of the link', new HikerLinkChangedError('raced'), 409, 'hiker_link_changed'],
  ['a missing Hiker', new HikerNotFoundError('missing'), 404, 'hiker_not_found'],
])('%s is refused with its code', async (_case, error, status, code) => {
  expect(await respond(fakeUnlink().mockRejectedValue(error))).toEqual(expectedJson(status, { error: code }))
})

test('a blank id is 404 hiker_not_found', async () => {
  const unlinkHiker = fakeUnlink()
  expect(await respond(unlinkHiker, eventWith([HIKERS_EDITOR_GROUP], ' '))).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  expect(unlinkHiker).not.toHaveBeenCalled()
})

test('any other failure is a 500 that hides the details', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(await respond(fakeUnlink().mockRejectedValue(new Error('DynamoDB details')))).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
