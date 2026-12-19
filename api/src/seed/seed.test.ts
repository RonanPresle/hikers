import { UpdateCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test } from 'vitest'
import type { DynamoClient } from '../db/client.ts'
import { parkItemSchema } from '../db/parks.ts'
import { trailItemSchema } from '../db/trails.ts'
import { SEED_PARKS, SEED_TRAILS } from './fixture.ts'
import { parseTableName } from './cli.ts'
import { seedTable, SeedLockConflictError } from './seed.ts'

type Item = Record<string, unknown>

type UpdateInput = UpdateCommand['input']

const conditionFailed = () => Object.assign(new Error('conditional check failed'), { name: 'ConditionalCheckFailedException' })

// Applies one `SET a = :a, b = if_not_exists(b, :x)` assignment list to an item.
const applyAssignments = (item: Item, input: UpdateInput): Item => {
  const names = input.ExpressionAttributeNames ?? {}
  const values = input.ExpressionAttributeValues ?? {}
  const next = { ...item }
  for (const assignment of (input.UpdateExpression ?? '').replace(/^SET /, '').split(', ')) {
    const [target = '', expr = ''] = assignment.split(' = ')
    const attr = names[target] ?? target
    const fallback = expr.startsWith('if_not_exists') ? values[':seededAt'] : values[expr]
    next[attr] = expr.startsWith('if_not_exists') ? (next[attr] ?? fallback) : fallback
  }
  return next
}

// A tiny in-memory table that understands the UpdateCommands the seed sends.
const fakeTable = (initial: Item[] = []) => {
  const items = new Map<string, Item>()
  const keyOf = (pk: unknown, sk: unknown) => `${String(pk)}|${String(sk)}`
  for (const item of initial) items.set(keyOf(item.pk, item.sk), item)
  const client: DynamoClient = {
    send: async (command: unknown) => {
      if (!(command instanceof UpdateCommand)) throw new Error('unexpected command')
      const key = keyOf(command.input.Key?.pk, command.input.Key?.sk)
      const existing = items.get(key)
      const ownerAttr = command.input.ExpressionAttributeNames?.['#owner']
      const ownedByOther = existing && ownerAttr && existing[ownerAttr] !== command.input.ExpressionAttributeValues?.[':id']
      if (command.input.ConditionExpression && ownedByOther) throw conditionFailed()
      items.set(key, applyAssignments({ ...command.input.Key, ...existing }, command.input))
      return {}
    },
  }
  return { client, items }
}

test('seeding stores every Park and Trail as items the app can parse', async () => {
  const { client, items } = fakeTable()
  await seedTable(client, 't')
  const parks = [...items.values()].filter((i) => i.pk === 'PARK').map((i) => parkItemSchema.parse(i))
  const trails = [...items.values()].filter((i) => i.pk === 'TRAIL').map((i) => trailItemSchema.parse(i))
  expect(parks).toHaveLength(SEED_PARKS.length)
  expect(trails).toHaveLength(SEED_TRAILS.length)
  expect([...items.values()].filter((i) => i.pk === 'UNIQUE#PARK')).toHaveLength(SEED_PARKS.length)
  expect([...items.values()].filter((i) => i.pk === 'UNIQUE#TRAIL')).toHaveLength(SEED_TRAILS.length)
})

test('seeding twice leaves the same items', async () => {
  const { client, items } = fakeTable()
  await seedTable(client, 't')
  const first = structuredClone([...items.entries()])
  await seedTable(client, 't')
  expect([...items.entries()]).toEqual(first)
})

test('seeding leaves items that are not in the fixture untouched, and keeps an item\'s createdAt', async () => {
  const other = { pk: 'PARK', sk: 'ID#other', id: 'other', name: 'Mine', createdAt: 'x', updatedAt: 'x' }
  const old = { pk: 'PARK', sk: `ID#${SEED_PARKS[0]?.id}`, id: SEED_PARKS[0]?.id, name: 'Old name', createdAt: '2020-01-01T00:00:00.000Z' }
  const { client, items } = fakeTable([other, old])
  await seedTable(client, 't')
  expect(items.get('PARK|ID#other')).toEqual(other)
  expect(items.get(`PARK|ID#${SEED_PARKS[0]?.id}`)).toMatchObject({ name: SEED_PARKS[0]?.name, createdAt: '2020-01-01T00:00:00.000Z' })
})

test('seeding refuses a Park whose name is already taken by another id', async () => {
  const park = SEED_PARKS[0]
  const lock = { pk: 'UNIQUE#PARK', sk: 'parc national du mont-tremblant', parkId: 'someone-else' }
  const { client } = fakeTable([lock])
  await expect(seedTable(client, 't')).rejects.toBeInstanceOf(SeedLockConflictError)
  expect(park).toBeDefined()
})

test('the command needs exactly one table name', () => {
  expect(parseTableName(['dev-hikers-data'])).toBe('dev-hikers-data')
  expect(() => parseTableName([])).toThrow('Usage')
  expect(() => parseTableName(['a', 'b'])).toThrow('Usage')
})
