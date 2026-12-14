import { expect, test } from 'vitest'
import { hikerInputSchema } from './hiker.ts'

test('takes a Hiker name without its surrounding spaces', () => {
  expect(hikerInputSchema.parse({ name: '  Zoé  ' })).toEqual({ name: 'Zoé' })
})

test.each([
  ['a blank name', { name: '   ' }],
  ['a name over 200 characters', { name: 'a'.repeat(201) }],
  ['a missing name', {}],
  ['another field, such as occasional', { name: 'Zoé', occasional: true }],
])('refuses %s', (_, input) => {
  expect(hikerInputSchema.safeParse(input).success).toBe(false)
})
