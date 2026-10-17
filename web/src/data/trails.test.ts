import { expect, test } from 'vitest'
import { trails } from './trails.ts'

test('contains the 23 trails of Parc national du Mont-Tremblant', () => {
  expect(trails).toHaveLength(23)
})
