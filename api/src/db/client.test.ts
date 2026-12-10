import { expect, test, vi } from 'vitest'
import {
  accountLockKey, getDefaultClient, getTableName, HikerAlreadyClaimedError, HikerConflictError, HikerLinkChangedError, idSk, normalizeName, PARK_PK, ParkConflictError,
  ParkHasTrailsError, ParkNotFoundError, resolveRepo, TRAIL_PK, TrailConflictError,
  TrailNotFoundError, UNIQUE_PARK_PK, UNIQUE_TRAIL_PK, uniqueParkSk, uniqueTrailSk,
  type DynamoClient,
} from './client.ts'

test('defines key constants and formats entity sort keys', () => {
  expect(PARK_PK).toBe('PARK')
  expect(TRAIL_PK).toBe('TRAIL')
  expect(UNIQUE_TRAIL_PK).toBe('UNIQUE#TRAIL')
  expect(idSk('abc-123')).toBe('ID#abc-123')
  expect(accountLockKey('sub-1')).toEqual({ pk: 'ACCOUNT#sub-1', sk: 'HIKER' })
})

test('normalizeName trims, collapses spaces, lowercases, and strips accents', () => {
  expect(normalizeName('  Mont   Saint-Élie\t ')).toBe('mont saint-elie')
})

test('uniqueTrailSk combines parkId and normalized trail name', () => {
  expect(uniqueTrailSk('park-1', '  L’Étang   Noir ')).toBe('park-1#l’etang noir')
})

test('defines UNIQUE_PARK_PK constant', () => {
  expect(UNIQUE_PARK_PK).toBe('UNIQUE#PARK')
})

test('uniqueParkSk normalizes park name', () => {
  expect(uniqueParkSk('  Mont   Saint-Élie\t ')).toBe('mont saint-elie')
})

test('domain error classes extend Error and set their name', () => {
  for (const [Ctor, name] of [
    [TrailNotFoundError, 'TrailNotFoundError'],
    [ParkNotFoundError, 'ParkNotFoundError'],
    [TrailConflictError, 'TrailConflictError'],
    [HikerConflictError, 'HikerConflictError'],
    [HikerAlreadyClaimedError, 'HikerAlreadyClaimedError'],
    [HikerLinkChangedError, 'HikerLinkChangedError'],
  ] as const) {
    const err = new Ctor('boom')
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe(name)
    expect(err.message).toBe('boom')
  }
})

test('ParkConflictError extends Error and sets its name', () => {
  const err = new ParkConflictError('duplicate')
  expect(err).toBeInstanceOf(Error)
  expect(err.name).toBe('ParkConflictError')
  expect(err.message).toBe('duplicate')
})

test('ParkHasTrailsError extends Error and sets its name', () => {
  const err = new ParkHasTrailsError('has trails')
  expect(err).toBeInstanceOf(Error)
  expect(err.name).toBe('ParkHasTrailsError')
  expect(err.message).toBe('has trails')
})

test('getTableName returns trimmed TABLE_NAME from env', () => {
  expect(getTableName({ TABLE_NAME: '  hikers-table  ' })).toBe('hikers-table')
})

test('getTableName throws when TABLE_NAME is missing or blank', () => {
  expect(() => getTableName({})).toThrow(/TABLE_NAME/)
  expect(() => getTableName({ TABLE_NAME: '   ' })).toThrow(/TABLE_NAME/)
})

test('getDefaultClient returns a cached DynamoDBDocumentClient', () => {
  const first = getDefaultClient()
  expect(typeof first.send).toBe('function')
  expect(getDefaultClient()).toBe(first)
})

test('resolveRepo returns provided client and tableName overrides', () => {
  const client = { send: async () => ({}) } as unknown as DynamoClient
  expect(resolveRepo({ client, tableName: 'custom-table' })).toEqual({ client, tableName: 'custom-table' })
})

test('resolveRepo falls back to default client and TABLE_NAME', () => {
  vi.stubEnv('TABLE_NAME', 'env-table')
  try {
    expect(resolveRepo()).toEqual({ client: getDefaultClient(), tableName: 'env-table' })
  } finally {
    vi.unstubAllEnvs()
  }
})
