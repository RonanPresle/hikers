import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerConflictError } from '../db/client.ts'
import { createHandler } from './create-hiker.ts'

const created = { id: 'h1', name: 'Zoé', occasional: false, hikeCount: 0, linked: false, mine: false }

const eventWith = (groups: unknown, body?: string) =>
  ({
    body, isBase64Encoded: false,
    requestContext: { authorizer: { jwt: { claims: groups === undefined ? {} : { 'cognito:groups': groups } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

test('an Editor adds a Hiker by its trimmed name', async () => {
  const createHiker = vi.fn().mockResolvedValue(created)
  const response = await createHandler({ createHiker })(eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: '  Zoé ' })))
  expect(response).toEqual(expectedJson(201, created))
  expect(createHiker).toHaveBeenCalledWith({ name: 'Zoé' })
})

test.each([
  ['a Viewer', [HIKERS_VIEWER_GROUP]],
  ['a caller with no group', undefined],
])('refuses %s as Not an Editor, and adds nothing', async (_, groups) => {
  const createHiker = vi.fn()
  const response = await createHandler({ createHiker })(eventWith(groups, JSON.stringify({ name: 'Zoé' })))
  expect(response).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(createHiker).not.toHaveBeenCalled()
})

test('refuses an unreadable body', async () => {
  const createHiker = vi.fn()
  const response = await createHandler({ createHiker })(eventWith([HIKERS_EDITOR_GROUP], '{not-json'))
  expect(response).toEqual(expectedJson(400, { error: 'invalid_json' }))
  expect(createHiker).not.toHaveBeenCalled()
})

test('refuses a blank name with the issue on the name field', async () => {
  const createHiker = vi.fn()
  const response = await createHandler({ createHiker })(eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: '  ' })))
  expect(response).toEqual(expectedJson(400, { error: 'invalid_hiker', issues: [{ path: 'name', code: 'too_short', min: 1 }] }))
  expect(createHiker).not.toHaveBeenCalled()
})

test('refuses a name another Hiker already has', async () => {
  const createHiker = vi.fn().mockRejectedValue(new HikerConflictError('duplicate'))
  const response = await createHandler({ createHiker })(eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: 'zoe' })))
  expect(response).toEqual(expectedJson(409, { error: 'hiker_name_taken' }))
})

test('hides an unexpected failure behind a 500', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const createHiker = vi.fn().mockRejectedValue(new Error('DynamoDB throttle details'))
    const response = await createHandler({ createHiker })(eventWith([HIKERS_EDITOR_GROUP], JSON.stringify({ name: 'Zoé' })))
    expect(response).toEqual(expectedJson(500, { error: 'internal_error' }))
    expect(errSpy).toHaveBeenCalledTimes(1)
  } finally {
    errSpy.mockRestore()
  }
})
