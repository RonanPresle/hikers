import { expect, test } from 'vitest'
import { formatZodIssues, trailInputSchema } from './trail.ts'

const VALID_PARK_ID = '550e8400-e29b-41d4-a716-446655440000'
const validInput = {
  name: 'Le Centenaire',
  parkId: VALID_PARK_ID,
  lengthKm: 9.6,
  elevationGainM: 634,
}

test('parses valid trail input and trims name', () => {
  expect(trailInputSchema.parse({ ...validInput, name: '  Le Centenaire  ' })).toEqual(validInput)
})

test('rejects blank name', () => {
  expect(trailInputSchema.safeParse({ ...validInput, name: '   ' }).success).toBe(false)
})

test('rejects name longer than 200 characters', () => {
  expect(trailInputSchema.safeParse({ ...validInput, name: 'a'.repeat(201) }).success).toBe(false)
})

test('rejects non-UUID parkId', () => {
  expect(trailInputSchema.safeParse({ ...validInput, parkId: 'not-a-uuid' }).success).toBe(false)
})

test('rejects non-positive lengthKm', () => {
  expect(trailInputSchema.safeParse({ ...validInput, lengthKm: 0 }).success).toBe(false)
})

test('defaults omitted elevationGainM to null', () => {
  const { elevationGainM: _, ...withoutElevation } = validInput
  expect(trailInputSchema.parse(withoutElevation)).toEqual({
    ...validInput,
    elevationGainM: null,
  })
})

test('rejects negative elevationGainM', () => {
  expect(trailInputSchema.safeParse({ ...validInput, elevationGainM: -1 }).success).toBe(false)
})

test('rejects unknown extra properties', () => {
  expect(trailInputSchema.safeParse({ ...validInput, extra: true }).success).toBe(false)
})

test('formatZodIssues maps Zod issues to path and message', () => {
  const result = trailInputSchema.safeParse({ ...validInput, name: '', lengthKm: -5 })
  expect(result.success).toBe(false)
  if (!result.success) {
    expect(formatZodIssues(result.error)).toEqual([
      { path: 'name', message: result.error.issues[0].message },
      { path: 'lengthKm', message: result.error.issues[1].message },
    ])
  }
})
