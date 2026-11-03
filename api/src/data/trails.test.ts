import { expect, test } from 'vitest'
import { trails } from './trails.ts'

test('contains the 23 trails of Parc national du Mont-Tremblant', () => {
  expect(trails).toHaveLength(23)
})

test('has unique trail names', () => {
  const names = trails.map((trail) => trail.name)

  expect(new Set(names).size).toBe(names.length)
})

test('has a positive length for every trail', () => {
  for (const trail of trails) {
    expect(trail.lengthKm).toBeGreaterThan(0)
  }
})

test('has a positive or null elevation gain for every trail', () => {
  for (const trail of trails) {
    if (trail.elevationGainM !== null) {
      expect(trail.elevationGainM).toBeGreaterThan(0)
    }
  }
})

test('has Le Toit-des-Laurentides at 14.6 km and 960 m', () => {
  expect(trails).toContainEqual({
    name: 'Le Toit-des-Laurentides',
    lengthKm: 14.6,
    elevationGainM: 960,
  })
})

test('has Belvédère des Chutes-Croche at 0.72 km and 25 m', () => {
  expect(trails).toContainEqual({
    name: 'Belvédère des Chutes-Croche',
    lengthKm: 0.72,
    elevationGainM: 25,
  })
})

test('has Le Malard at 17.6 km with no elevation gain', () => {
  expect(trails).toContainEqual({
    name: 'Le Malard',
    lengthKm: 17.6,
    elevationGainM: null,
  })
})
