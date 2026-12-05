import { expect, test } from 'vitest'
import { parkInputSchema } from './park.ts'

test('parses valid park input and trims name', () => {
  expect(parkInputSchema.parse({ name: '  Mont-Tremblant  ' })).toEqual({ name: 'Mont-Tremblant' })
})

test('rejects blank name', () => {
  expect(parkInputSchema.safeParse({ name: '   ' }).success).toBe(false)
})

test('rejects name longer than 200 characters', () => {
  expect(parkInputSchema.safeParse({ name: 'a'.repeat(201) }).success).toBe(false)
})

test('rejects unknown extra properties', () => {
  expect(parkInputSchema.safeParse({ name: 'Oka', extra: true }).success).toBe(false)
})
