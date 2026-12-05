import { randomUUID } from 'node:crypto'
import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import type { Trail } from '../types/trail.ts'
import type { TrailInput } from '../validation/trail.ts'
import {
  idSk, PARK_PK, ParkNotFoundError, resolveRepo, TRAIL_PK, TrailConflictError, TrailNotFoundError,
  UNIQUE_TRAIL_PK, uniqueTrailSk, type RepoOptions,
} from './client.ts'
import { getPark, listParks } from './parks.ts'

type TrailItem = {
  id: string
  name: string
  parkId: string
  lengthKm: number
  elevationGainM?: number | null
}

const toTrail = (item: TrailItem, parkName: string): Trail => ({
  id: item.id,
  name: item.name,
  parkId: item.parkId,
  parkName,
  lengthKm: item.lengthKm,
  elevationGainM: item.elevationGainM ?? null,
})

export const listTrails = async (options?: RepoOptions): Promise<Trail[]> => {
  const { client, tableName } = resolveRepo(options)
  const items: TrailItem[] = []
  let exclusiveStartKey: Record<string, unknown> | undefined
  do {
    const res = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': TRAIL_PK },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    )
    for (const item of (res.Items ?? []) as TrailItem[]) items.push(item)
    exclusiveStartKey = res.LastEvaluatedKey
  } while (exclusiveStartKey)
  if (items.length === 0) return []
  const parks = await listParks(options)
  const parkNames = new Map(parks.map((p) => [p.id, p.name]))
  return items.map((item) => toTrail(item, parkNames.get(item.parkId) ?? ''))
}

export const getTrail = async (id: string, options?: RepoOptions): Promise<Trail | null> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: TRAIL_PK, sk: idSk(id) } }),
  )
  if (!res.Item) return null
  const item = res.Item as TrailItem
  const park = await getPark(item.parkId, options)
  return toTrail(item, park?.name ?? '')
}

type TransactionCanceledLike = Error & { CancellationReasons?: Array<{ Code?: string }> }

const cancellationReasons = (err: unknown): Array<{ Code?: string }> | null =>
  err instanceof Error && err.name === 'TransactionCanceledException'
    ? ((err as TransactionCanceledLike).CancellationReasons ?? [])
    : null

export const createTrail = async (input: TrailInput, options?: RepoOptions): Promise<Trail> => {
  const { client, tableName } = resolveRepo(options)
  const park = await getPark(input.parkId, options)
  if (!park) throw new ParkNotFoundError(`Park ${input.parkId} not found`)
  const id = randomUUID()
  const now = new Date().toISOString()
  const { name, parkId, lengthKm, elevationGainM } = input
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          { ConditionCheck: { TableName: tableName, Key: { pk: PARK_PK, sk: idSk(parkId) }, ConditionExpression: 'attribute_exists(pk)' } },
          {
            Put: {
              TableName: tableName,
              Item: {
                pk: TRAIL_PK, sk: idSk(id), entityType: 'TRAIL', id,
                name, parkId, lengthKm, elevationGainM, createdAt: now, updatedAt: now,
              },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: { pk: UNIQUE_TRAIL_PK, sk: uniqueTrailSk(parkId, name), entityType: 'UNIQUE_TRAIL', trailId: id },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
        ],
      }),
    )
  } catch (err) {
    const reasons = cancellationReasons(err)
    if (reasons?.[0]?.Code === 'ConditionalCheckFailed') throw new ParkNotFoundError(`Park ${parkId} not found`)
    if (reasons?.[2]?.Code === 'ConditionalCheckFailed') throw new TrailConflictError(`Trail ${name} already exists in park ${parkId}`)
    throw err
  }
  return toTrail({ id, name, parkId, lengthKm, elevationGainM }, park.name)
}

export const deleteTrail = async (id: string, options?: RepoOptions): Promise<void> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: TRAIL_PK, sk: idSk(id) } }),
  )
  if (!res.Item) throw new TrailNotFoundError(`Trail ${id} not found`)
  const existing = res.Item as TrailItem
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          { Delete: { TableName: tableName, Key: { pk: TRAIL_PK, sk: idSk(id) }, ConditionExpression: 'attribute_exists(pk)' } },
          { Delete: { TableName: tableName, Key: { pk: UNIQUE_TRAIL_PK, sk: uniqueTrailSk(existing.parkId, existing.name) }, ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': id } } },
        ],
      }),
    )
  } catch (err) {
    if (cancellationReasons(err)?.[0]?.Code === 'ConditionalCheckFailed') throw new TrailNotFoundError(`Trail ${id} not found`)
    throw err
  }
}

export const updateTrail = async (id: string, input: TrailInput, options?: RepoOptions): Promise<Trail> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: TRAIL_PK, sk: idSk(id) } }),
  )
  if (!res.Item) throw new TrailNotFoundError(`Trail ${id} not found`)
  const existing = res.Item as TrailItem
  const park = await getPark(input.parkId, options)
  if (!park) throw new ParkNotFoundError(`Park ${input.parkId} not found`)
  const now = new Date().toISOString()
  const { name, parkId, lengthKm, elevationGainM } = input
  const oldLockSk = uniqueTrailSk(existing.parkId, existing.name)
  const newLockSk = uniqueTrailSk(parkId, name)
  const lockChanged = oldLockSk !== newLockSk
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          { ConditionCheck: { TableName: tableName, Key: { pk: PARK_PK, sk: idSk(parkId) }, ConditionExpression: 'attribute_exists(pk)' } },
          {
            Update: {
              TableName: tableName,
              Key: { pk: TRAIL_PK, sk: idSk(id) },
              ConditionExpression: 'attribute_exists(pk)',
              UpdateExpression: 'SET #name = :name, parkId = :parkId, lengthKm = :lengthKm, elevationGainM = :elevationGainM, updatedAt = :updatedAt',
              ExpressionAttributeNames: { '#name': 'name' },
              ExpressionAttributeValues: {
                ':name': name, ':parkId': parkId, ':lengthKm': lengthKm, ':elevationGainM': elevationGainM, ':updatedAt': now,
              },
            },
          },
          ...(lockChanged ? [
            { Delete: { TableName: tableName, Key: { pk: UNIQUE_TRAIL_PK, sk: oldLockSk }, ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': id } } },
            { Put: { TableName: tableName, Item: { pk: UNIQUE_TRAIL_PK, sk: newLockSk, entityType: 'UNIQUE_TRAIL', trailId: id }, ConditionExpression: 'attribute_not_exists(pk)' } },
          ] : [
            { ConditionCheck: { TableName: tableName, Key: { pk: UNIQUE_TRAIL_PK, sk: oldLockSk }, ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': id } } },
          ]),
        ],
      }),
    )
  } catch (err) {
    const reasons = cancellationReasons(err)
    if (reasons?.[0]?.Code === 'ConditionalCheckFailed') throw new ParkNotFoundError(`Park ${parkId} not found`)
    if (reasons?.[1]?.Code === 'ConditionalCheckFailed') throw new TrailNotFoundError(`Trail ${id} not found`)
    if (lockChanged && reasons?.[3]?.Code === 'ConditionalCheckFailed') throw new TrailConflictError(`Trail ${name} already exists in park ${parkId}`)
    throw err
  }
  return toTrail({ id, name, parkId, lengthKm, elevationGainM }, park.name)
}
