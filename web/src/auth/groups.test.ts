import { expect, test } from 'vitest'
import { HIKERS_EDITOR_GROUP, isEditor } from './groups.ts'

test('isEditor returns true when cognito:groups array includes hikers-editor', () => {
  expect(isEditor({ 'cognito:groups': ['hikers-viewer', HIKERS_EDITOR_GROUP] })).toBe(true)
})

test('isEditor returns true when cognito:groups is the hikers-editor string', () => {
  expect(isEditor({ 'cognito:groups': HIKERS_EDITOR_GROUP })).toBe(true)
})

test.each([
  ['missing payload', undefined],
  ['missing groups claim', {}],
  ['viewer-only group', { 'cognito:groups': ['hikers-viewer'] }],
  ['unrelated string group', { 'cognito:groups': 'other-group' }],
])('isEditor returns false for %s', (_label, payload) => {
  expect(isEditor(payload)).toBe(false)
})
