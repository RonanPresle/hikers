import { expect, test } from 'vitest'
import { parkInputSchema } from './park.ts'

test('parses valid park input and trims name', () => {
  expect(parkInputSchema.parse({ name: '  Mont-Tremblant  ' })).toEqual({ name: 'Mont-Tremblant' })
})

test('rejects blank name', () => {
  expect(parkInputSchema.safeParse({ name: '   ' }).success).toBe(false)
})
