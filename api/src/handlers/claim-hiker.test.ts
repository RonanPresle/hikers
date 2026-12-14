import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerAlreadyClaimedError, HikerLinkChangedError, HikerNotFoundError } from '../db/client.ts'
import { createHandler, type ClaimHikerDeps } from './claim-hiker.ts'

const eventWith = (groups: string[], id = 'h1', sub: string | null = 'sub-me') =>
  ({
    pathParameters: { id },
    requestContext: { authorizer: { jwt: { claims: { 'cognito:groups': groups, ...(sub ? { sub } : {}) } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const claimed = { id: 'h1', name: 'Ronan', occasional: false, hikeCount: 0, linked: true, mine: true }
const fakeClaim = () => vi.fn<ClaimHikerDeps['claimHiker']>()
const respond = (claimHiker: ClaimHikerDeps['claimHiker'], event = eventWith([HIKERS_EDITOR_GROUP])) =>
  createHandler({ claimHiker })(event)

test('an Editor claims a Hiker for their own account: 200 with the Hiker', async () => {
  const claimHiker = fakeClaim().mockResolvedValue(claimed)
  expect(await respond(claimHiker)).toEqual(expectedJson(200, claimed))
  expect(claimHiker).toHaveBeenCalledWith('h1', 'sub-me')
})

test('a Viewer is refused as Not an Editor, and nothing is claimed', async () => {
  const claimHiker = fakeClaim()
  expect(await respond(claimHiker, eventWith([HIKERS_VIEWER_GROUP]))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(claimHiker).not.toHaveBeenCalled()
})

test.each([
  ['a Hiker another account has', new HikerAlreadyClaimedError('taken'), 409, 'hiker_already_claimed'],
  ['a claim racing a change of either link', new HikerLinkChangedError('raced'), 409, 'hiker_link_changed'],
  ['a missing Hiker', new HikerNotFoundError('missing'), 404, 'hiker_not_found'],
])('%s is refused with its code', async (_case, error, status, code) => {
  expect(await respond(fakeClaim().mockRejectedValue(error))).toEqual(expectedJson(status, { error: code }))
})

test('a blank id is 404 hiker_not_found, and a token with no account is Not an Editor', async () => {
  const claimHiker = fakeClaim()
  expect(await respond(claimHiker, eventWith([HIKERS_EDITOR_GROUP], ' '))).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  expect(await respond(claimHiker, eventWith([HIKERS_EDITOR_GROUP], 'h1', null))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(claimHiker).not.toHaveBeenCalled()
})

test('any other failure is a 500 that hides the details', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(await respond(fakeClaim().mockRejectedValue(new Error('DynamoDB details')))).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
