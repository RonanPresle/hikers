import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { expect, test } from 'vitest'
import {
  forbiddenResponse,
  getGroups,
  hasAnyGroup,
  HIKERS_EDITOR_GROUP,
  HIKERS_VIEWER_GROUP,
} from './groups.ts'

const eventWithClaims = (claims?: Record<string, unknown>) =>
  ({ requestContext: { authorizer: { jwt: { claims } } } }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer

test('extracts groups from a string array claim', () => {
  const event = eventWithClaims({ 'cognito:groups': [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] })
  expect(getGroups(event)).toEqual([HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])
})

test('extracts groups from a space-separated bracketed string', () => {
  const event = eventWithClaims({ 'cognito:groups': '[hikers-viewer hikers-editor]' })
  expect(getGroups(event)).toEqual([HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])
})

test('extracts groups from a comma-separated bracketed string', () => {
  const event = eventWithClaims({ 'cognito:groups': '[hikers-viewer, hikers-editor]' })
  expect(getGroups(event)).toEqual([HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])
})

test('returns an empty array for an empty bracketed string', () => {
  const event = eventWithClaims({ 'cognito:groups': '[]' })
  expect(getGroups(event)).toEqual([])
})

test('extracts a single plain string group claim', () => {
  const event = eventWithClaims({ 'cognito:groups': HIKERS_VIEWER_GROUP })
  expect(getGroups(event)).toEqual([HIKERS_VIEWER_GROUP])
})

test('returns an empty array for a blank string claim', () => {
  const event = eventWithClaims({ 'cognito:groups': '   ' })
  expect(getGroups(event)).toEqual([])
})

test('fails closed when JWT authorizer context is missing', () => {
  expect(getGroups({} as APIGatewayProxyEventV2WithJWTAuthorizer)).toEqual([])
})

test('hasAnyGroup returns true when caller has an allowed group', () => {
  const event = eventWithClaims({ 'cognito:groups': '[hikers-editor]' })
  expect(hasAnyGroup(event, [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])).toBe(true)
})

test('hasAnyGroup returns false for an unrelated group', () => {
  const event = eventWithClaims({ 'cognito:groups': ['other-app-admin'] })
  expect(hasAnyGroup(event, [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP])).toBe(false)
})

test('forbiddenResponse returns a 403 JSON response', () => {
  expect(forbiddenResponse()).toEqual({
    statusCode: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Forbidden' }),
  })
})
