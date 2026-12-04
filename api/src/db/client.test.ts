import { expect, test } from 'vitest'
import {
  idSk,
  normalizeTrailName,
  PARK_PK,
  TRAIL_PK,
  UNIQUE_TRAIL_PK,
  uniqueTrailSk,
} from './client.ts'

test('defines key constants and formats entity sort keys', () => {
  expect(PARK_PK).toBe('PARK')
  expect(TRAIL_PK).toBe('TRAIL')
  expect(UNIQUE_TRAIL_PK).toBe('UNIQUE#TRAIL')
  expect(idSk('abc-123')).toBe('ID#abc-123')
})

test('normalizeTrailName trims, collapses spaces, lowercases, and strips accents', () => {
  expect(normalizeTrailName('  Mont   Saint-Élie\t ')).toBe('mont saint-elie')
})

test('uniqueTrailSk combines parkId and normalized trail name', () => {
  expect(uniqueTrailSk('park-1', '  L’Étang   Noir ')).toBe('park-1#l’etang noir')
})
