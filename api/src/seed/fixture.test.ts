import { expect, test } from 'vitest'
import { parkItemSchema } from '../db/parks.ts'
import { trailItemSchema } from '../db/trails.ts'
import { uniqueParkSk, uniqueTrailSk } from '../db/client.ts'
import { parkInputSchema } from '../validation/park.ts'
import { trailInputSchema } from '../validation/trail.ts'
import { SEED_PARKS, SEED_TRAILS } from './fixture.ts'

test('every seed Park passes the API input and the stored item schemas', () => {
  for (const park of SEED_PARKS) {
    expect(parkInputSchema.safeParse({ name: park.name }).success, park.name).toBe(true)
    expect(parkItemSchema.safeParse(park).success, park.name).toBe(true)
  }
})

test('every seed Trail passes the API input and the stored item schemas', () => {
  for (const { id: _id, ...input } of SEED_TRAILS) {
    expect(trailInputSchema.safeParse(input).success, input.name).toBe(true)
  }
  for (const trail of SEED_TRAILS) expect(trailItemSchema.safeParse(trail).success, trail.name).toBe(true)
})

test('seed ids and name locks are unique, and every Trail belongs to a seed Park', () => {
  const ids = [...SEED_PARKS, ...SEED_TRAILS].map((i) => i.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(new Set(SEED_PARKS.map((p) => uniqueParkSk(p.name))).size).toBe(SEED_PARKS.length)
  expect(new Set(SEED_TRAILS.map((t) => uniqueTrailSk(t.parkId, t.name))).size).toBe(SEED_TRAILS.length)
  const parkIds = new Set(SEED_PARKS.map((p) => p.id))
  for (const trail of SEED_TRAILS) expect(parkIds.has(trail.parkId), trail.name).toBe(true)
})
