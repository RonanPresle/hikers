import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerChangedError, HikerLinkChangedError, HikerNotFoundError, HikerOnHikesError } from '../db/client.ts'
import { createHandler, type DeleteHikerDeps } from './delete-hiker.ts'

const eventWith = (groups: string[], id?: string) =>
  ({
    pathParameters: id === undefined ? undefined : { id },
    requestContext: { authorizer: { jwt: { claims: { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const fakeDelete = () => vi.fn<DeleteHikerDeps['deleteHiker']>()
const respond = (deleteHiker: DeleteHikerDeps['deleteHiker'], event = eventWith([HIKERS_EDITOR_GROUP], 'h1')) =>
  createHandler({ deleteHiker })(event)

test('an Editor removes a Hiker: 204', async () => {
  const deleteHiker = fakeDelete().mockResolvedValue(undefined)
  expect(await respond(deleteHiker)).toEqual({ statusCode: 204 })
  expect(deleteHiker).toHaveBeenCalledWith('h1')
})

test('a Viewer is refused as Not an Editor, and nothing is removed', async () => {
  const deleteHiker = fakeDelete()
  expect(await respond(deleteHiker, eventWith([HIKERS_VIEWER_GROUP], 'h1'))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(deleteHiker).not.toHaveBeenCalled()
})

test('a Hiker on Hikes is refused with 409 hiker_on_hikes and the count', async () => {
  const deleteHiker = fakeDelete().mockRejectedValue(new HikerOnHikesError(3))
  expect(await respond(deleteHiker)).toEqual(expectedJson(409, { error: 'hiker_on_hikes', hikeCount: 3 }))
})

test('a Hiker claimed or unlinked while being removed is refused with 409 hiker_link_changed', async () => {
  const deleteHiker = fakeDelete().mockRejectedValue(new HikerLinkChangedError('raced'))
  expect(await respond(deleteHiker)).toEqual(expectedJson(409, { error: 'hiker_link_changed' }))
})

test('a missing Hiker, or a blank id, is 404 hiker_not_found', async () => {
  const deleteHiker = fakeDelete().mockRejectedValue(new HikerNotFoundError('missing'))
  expect(await respond(deleteHiker)).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  const untouched = fakeDelete()
  expect(await respond(untouched, eventWith([HIKERS_EDITOR_GROUP], '  '))).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  expect(untouched).not.toHaveBeenCalled()
})

test('a Hiker changed by another write since it was read is refused with 409 hiker_changed', async () => {
  const deleteHiker = fakeDelete().mockRejectedValue(new HikerChangedError('renamed meanwhile'))
  expect(await respond(deleteHiker)).toEqual(expectedJson(409, { error: 'hiker_changed' }))
})

test('any other failure is a 500 that hides the details', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const deleteHiker = fakeDelete().mockRejectedValue(new Error('DynamoDB throttle details'))
    expect(await respond(deleteHiker)).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
