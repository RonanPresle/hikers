import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test, vi } from 'vitest'
import { HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { HikerNotFoundError } from '../db/client.ts'
import { createHandler, type SetHikerOccasionalDeps } from './set-hiker-occasional.ts'

const marked = { id: 'h1', name: 'Léa', occasional: true, hikeCount: 2, linked: true, mine: true }

const eventWith = (groups: string[], body: string | undefined, id = 'h1') =>
  ({
    body, isBase64Encoded: false, pathParameters: { id },
    requestContext: { authorizer: { jwt: { claims: { 'cognito:groups': groups, sub: 'sub-1' } } } },
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

const editorEvent = (body = JSON.stringify({ occasional: true }), id = 'h1') => eventWith([HIKERS_EDITOR_GROUP], body, id)

const expectedJson = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

const fakeSet = () => vi.fn<SetHikerOccasionalDeps['setHikerOccasional']>()
const respond = (setHikerOccasional: SetHikerOccasionalDeps['setHikerOccasional'], event = editorEvent()) =>
  createHandler({ setHikerOccasional })(event)

test('an Editor marks a Hiker occasional, or regular again, as seen by their account', async () => {
  const setHikerOccasional = fakeSet().mockResolvedValue(marked)
  expect(await respond(setHikerOccasional)).toEqual(expectedJson(200, marked))
  expect(setHikerOccasional).toHaveBeenCalledWith('h1', true, 'sub-1')
  await respond(setHikerOccasional, editorEvent(JSON.stringify({ occasional: false })))
  expect(setHikerOccasional).toHaveBeenLastCalledWith('h1', false, 'sub-1')
})

test('a Viewer is refused as Not an Editor, and nothing changes', async () => {
  const setHikerOccasional = fakeSet()
  expect(await respond(setHikerOccasional, eventWith([HIKERS_VIEWER_GROUP], JSON.stringify({ occasional: true })))).toEqual(expectedJson(403, { error: 'forbidden' }))
  expect(setHikerOccasional).not.toHaveBeenCalled()
})

test('a missing Hiker, or a blank id, is 404 hiker_not_found', async () => {
  const setHikerOccasional = fakeSet().mockRejectedValue(new HikerNotFoundError('missing'))
  expect(await respond(setHikerOccasional)).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  const untouched = fakeSet()
  expect(await respond(untouched, editorEvent(undefined, ' '))).toEqual(expectedJson(404, { error: 'hiker_not_found' }))
  expect(untouched).not.toHaveBeenCalled()
})

test('a body that is not JSON, or has no true/false flag, is refused and nothing changes', async () => {
  const setHikerOccasional = fakeSet()
  expect(await respond(setHikerOccasional, editorEvent('{'))).toEqual(expectedJson(400, { error: 'invalid_json' }))
  expect(await respond(setHikerOccasional, editorEvent(JSON.stringify({ occasional: 'yes' })))).toEqual(
    expectedJson(400, { error: 'invalid_hiker', issues: [{ path: 'occasional', code: 'invalid_type' }] }),
  )
  expect(await respond(setHikerOccasional, editorEvent(JSON.stringify({ occasional: true, name: 'Léa' })))).toMatchObject({ statusCode: 400 })
  expect(setHikerOccasional).not.toHaveBeenCalled()
})

test('any other failure is a 500 that hides the details', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const setHikerOccasional = fakeSet().mockRejectedValue(new Error('DynamoDB throttle details'))
    expect(await respond(setHikerOccasional)).toEqual(expectedJson(500, { error: 'internal_error' }))
  } finally {
    errSpy.mockRestore()
  }
})
