import { expect, test } from 'vitest'
import { HIKERS_EDITOR_GROUP, isEditor } from './groups.ts'

test('isEditor returns true when cognito:groups array includes hikers-editor', () => {
  expect(isEditor({ 'cognito:groups': ['hikers-viewer', HIKERS_EDITOR_GROUP] })).toBe(true)
})
