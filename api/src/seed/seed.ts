import { UpdateCommand } from '@aws-sdk/lib-dynamodb'
import {
  idSk, PARK_PK, TRAIL_PK, UNIQUE_PARK_PK, UNIQUE_TRAIL_PK, uniqueParkSk, uniqueTrailSk, type DynamoClient,
} from '../db/client.ts'
import { SEED_PARKS, SEED_TRAILS, SEEDED_AT, type SeedPark, type SeedTrail } from './fixture.ts'

export class SeedLockConflictError extends Error {
  override readonly name = 'SeedLockConflictError'
}

type Seeder = { client: DynamoClient; tableName: string }

const isConditionFailure = (err: unknown): boolean => err instanceof Error && err.name === 'ConditionalCheckFailedException'

// Sets the fields of one item by key. Items of other keys are never read or touched.
const upsertItem = (
  { client, tableName }: Seeder, key: { pk: string; sk: string }, fields: Record<string, string | number | null>,
) => {
  const names = Object.keys(fields)
  return client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: key,
      UpdateExpression: `SET ${names.map((n) => `#${n} = :${n}`).join(', ')}, createdAt = if_not_exists(createdAt, :seededAt), updatedAt = :seededAt`,
      ExpressionAttributeNames: Object.fromEntries(names.map((n) => [`#${n}`, n])),
      ExpressionAttributeValues: { ...Object.fromEntries(names.map((n) => [`:${n}`, fields[n]])), ':seededAt': SEEDED_AT },
    }),
  )
}

// A name lock held by another item means the table already has that Park or Trail under another id.
const upsertLock = async (
  { client, tableName }: Seeder, key: { pk: string; sk: string }, ownerField: 'parkId' | 'trailId', ownerId: string, label: string,
) => {
  try {
    await client.send(
      new UpdateCommand({
        TableName: tableName,
        Key: key,
        UpdateExpression: 'SET entityType = :entityType, #owner = :id',
        ConditionExpression: 'attribute_not_exists(pk) OR #owner = :id',
        ExpressionAttributeNames: { '#owner': ownerField },
        ExpressionAttributeValues: { ':id': ownerId, ':entityType': key.pk.replace('#', '_') },
      }),
    )
  } catch (err) {
    if (isConditionFailure(err)) throw new SeedLockConflictError(`${label} already exists in the table under another id`)
    throw err
  }
}

const seedPark = async (seeder: Seeder, park: SeedPark) => {
  await upsertLock(seeder, { pk: UNIQUE_PARK_PK, sk: uniqueParkSk(park.name) }, 'parkId', park.id, `Park ${park.name}`)
  await upsertItem(seeder, { pk: PARK_PK, sk: idSk(park.id) }, { entityType: 'PARK', id: park.id, name: park.name })
}

const seedTrail = async (seeder: Seeder, trail: SeedTrail) => {
  await upsertLock(seeder, { pk: UNIQUE_TRAIL_PK, sk: uniqueTrailSk(trail.parkId, trail.name) }, 'trailId', trail.id, `Trail ${trail.name}`)
  await upsertItem(seeder, { pk: TRAIL_PK, sk: idSk(trail.id) }, {
    entityType: 'TRAIL', id: trail.id, name: trail.name, parkId: trail.parkId, lengthKm: trail.lengthKm, elevationGainM: trail.elevationGainM,
  })
}

/** Upserts the seed dataset into `tableName` by key: running it again leaves the same items, and other items stay. */
export const seedTable = async (client: DynamoClient, tableName: string): Promise<{ parks: number; trails: number }> => {
  const seeder = { client, tableName }
  for (const park of SEED_PARKS) await seedPark(seeder, park)
  for (const trail of SEED_TRAILS) await seedTrail(seeder, trail)
  return { parks: SEED_PARKS.length, trails: SEED_TRAILS.length }
}
