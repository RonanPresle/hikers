import { expect, test } from 'vitest'
import { idSk, PARK_PK, TRAIL_PK, UNIQUE_TRAIL_PK } from './client.ts'

test('defines key constants and formats entity sort keys', () => {
  expect(PARK_PK).toBe('PARK')
  expect(TRAIL_PK).toBe('TRAIL')
  expect(UNIQUE_TRAIL_PK).toBe('UNIQUE#TRAIL')
  expect(idSk('abc-123')).toBe('ID#abc-123')
})
