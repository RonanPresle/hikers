import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerChangedError, HikerConflictError, HikerNotFoundError } from '../db/client.ts'
import { createHandler, type RenameHikerDeps } from './rename-hiker.ts'

const renamed = { id: 'h1', name: 'Léa', occasional: false, hikeCount: 2, linked: true, mine: true }

const eventWith = (groups: string[], body: string | undefined, id = 'h1') =>
  ({
    body, isBase64Encoded: false, pathParameters: { id },
    requestContext: { authorizer: { jwt: { claims: { 'cognito:groups': groups, sub: 'sub-1' } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const editorEvent = (body = JSON.stringify({ name: 'Léa' }), id = 'h1') => eventWith([HIKERS_EDITOR_GROUP], body, id)

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const fakeRename = () => vi.fn<RenameHikerDeps['renameHiker']>()
const respond = (renameHiker: RenameHikerDeps['renameHiker'], event = editorEvent()) => createHandler({ renameHiker })(event)

test('an Editor renames a Hiker by its trimmed name, as seen by their account', async () => {
  const renameHiker = fakeRename().mockResolvedValue(renamed)
  expect(await respond(renameHiker, editorEvent(JSON.stringify({ name: '  Léa ' })))).toEqual(expectedJson(200, renamed))
  expect(renameHiker).toHaveBeenCalledWith('h1', { name: 'Léa' }, 'sub-1')
})

test('a Viewer is refused as Not an Editor, and nothing is renamed', async () => {
  const renameHiker = fakeRename()
  expect(await respond(renameHiker, eventWith([HIKERS_VIEWER_GROUP], JSON.stringify({ name: 'Léa' })))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(renameHiker).not.toHaveBeenCalled()
})

test('a name another Hiker has is 409 hiker_name_taken', async () => {
  const renameHiker = fakeRename().mockRejectedValue(new HikerConflictError('taken'))
  expect(await respond(renameHiker)).toEqual(expectedJson(409, { error: 'hiker_name_taken' }))
})

test('a Hiker changed by another write since it was read is 409 hiker_changed', async () => {
  const renameHiker = fakeRename().mockRejectedValue(new HikerChangedError('renamed meanwhile'))
  expect(await respond(renameHiker)).toEqual(expectedJson(409, { error: 'hiker_changed' }))
})

test('a missing Hiker, or a blank id, is 404 hiker_not_found', async () => {
  const renameHiker = fakeRename().mockRejectedValue(new HikerNotFoundError('missing'))
  expect(await respond(renameHiker)).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  const untouched = fakeRename()
  expect(await respond(untouched, editorEvent(undefined, ' '))).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  expect(untouched).not.toHaveBeenCalled()
})

test('a body that is not JSON, or not a valid name, is refused and nothing is renamed', async () => {
  const renameHiker = fakeRename()
  expect(await respond(renameHiker, editorEvent('{'))).toEqual(expectedJson(400, { error: 'invalid_json' }))
  const blank = await respond(renameHiker, editorEvent(JSON.stringify({ name: '  ' })))
  expect(blank).toMatchObject({ statusCode: 400 })
  expect(JSON.parse(String(blank.body))).toMatchObject({ error: 'invalid_hiker' })
  expect(renameHiker).not.toHaveBeenCalled()
})

test('any other failure is a 500 that hides the details', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const renameHiker = fakeRename().mockRejectedValue(new Error('DynamoDB throttle details'))
    expect(await respond(renameHiker)).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
