import { expect, test } from 'vitest'
import { parkInputSchema } from './park.ts'
import { validationIssues } from './issues.ts'
import { trailInputSchema } from './trail.ts'

const issuesOf = (schema: typeof parkInputSchema | typeof trailInputSchema, input: unknown) => {
  const result = schema.safeParse(input)
  return result.success ? [] : validationIssues(result.error)
}

test('codes each refused field with the bound the web needs to word it', () => {
  expect(issuesOf(trailInputSchema, { name: ' ', parkId: 'nope', lengthKm: 0, elevationGainM: -1 })).toEqual([
    { path: 'name', code: 'too_short', min: 1 },
    { path: 'parkId', code: 'invalid_format' },
    { path: 'lengthKm', code: 'too_small', min: 0, inclusive: false },
    { path: 'elevationGainM', code: 'too_small', min: 0, inclusive: true },
  ])
})

test('codes a too long name with its maximum', () => {
  expect(issuesOf(parkInputSchema, { name: 'a'.repeat(201) })).toEqual([{ path: 'name', code: 'too_long', max: 200 }])
})

test('codes a missing field and each unknown field', () => {
  expect(issuesOf(parkInputSchema, { extra: 1, other: 2 })).toEqual([
    { path: 'name', code: 'invalid_type' },
    { path: 'extra', code: 'unknown_field' },
    { path: 'other', code: 'unknown_field' },
  ])
})
