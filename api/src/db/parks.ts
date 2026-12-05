import { randomUUID } from 'node:crypto'
import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import type { Park } from '../types/park.ts'
import type { ParkInput } from '../validation/park.ts'
import {
  idSk, PARK_PK, ParkConflictError, ParkHasTrailsError, ParkNotFoundError, resolveRepo, UNIQUE_PARK_PK,
  UNIQUE_TRAIL_PK, uniqueParkSk, type RepoOptions,
} from './client.ts'

type ParkItem = { id: string; name: string }
const toPark = (item: ParkItem): Park => ({ id: item.id, name: item.name })

export const listParks = async (options?: RepoOptions): Promise<Park[]> => {
  const { client, tableName } = resolveRepo(options)
  const parks: Park[] = []
  let exclusiveStartKey: Record<string, unknown> | undefined
  do {
    const res = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': PARK_PK },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    )
    for (const item of (res.Items ?? []) as ParkItem[]) parks.push(toPark(item))
    exclusiveStartKey = res.LastEvaluatedKey
  } while (exclusiveStartKey)
  return parks
}

export const getPark = async (id: string, options?: RepoOptions): Promise<Park | null> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: PARK_PK, sk: idSk(id) } }),
  )
  return res.Item ? toPark(res.Item as ParkItem) : null
}

type TransactionCanceledLike = Error & { CancellationReasons?: Array<{ Code?: string }> }

const cancellationReasons = (err: unknown): Array<{ Code?: string }> | null =>
  err instanceof Error && err.name === 'TransactionCanceledException'
    ? ((err as TransactionCanceledLike).CancellationReasons ?? [])
    : null

export const createPark = async (input: ParkInput, options?: RepoOptions): Promise<Park> => {
  const { client, tableName } = resolveRepo(options)
  const id = randomUUID()
  const now = new Date().toISOString()
  const { name } = input
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: { pk: PARK_PK, sk: idSk(id), entityType: 'PARK', id, name, createdAt: now, updatedAt: now },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: { pk: UNIQUE_PARK_PK, sk: uniqueParkSk(name), entityType: 'UNIQUE_PARK', parkId: id },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
        ],
      }),
    )
  } catch (err) {
    if (cancellationReasons(err)?.[1]?.Code === 'ConditionalCheckFailed') {
      throw new ParkConflictError(`Park ${name} already exists`)
    }
    throw err
  }
  return toPark({ id, name })
}

export const updatePark = async (id: string, input: ParkInput, options?: RepoOptions): Promise<Park> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: PARK_PK, sk: idSk(id) } }),
  )
  if (!res.Item) throw new ParkNotFoundError(`Park ${id} not found`)
  const existing = res.Item as ParkItem
  const oldLockSk = uniqueParkSk(existing.name)
  const newLockSk = uniqueParkSk(input.name)
  const lockChanged = oldLockSk !== newLockSk
  const now = new Date().toISOString()
  const lockCondition = { ConditionExpression: 'attribute_not_exists(pk) OR parkId = :id', ExpressionAttributeValues: { ':id': id } }
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: tableName,
              Key: { pk: PARK_PK, sk: idSk(id) },
              ConditionExpression: 'attribute_exists(pk)',
              UpdateExpression: 'SET #name = :name, updatedAt = :updatedAt',
              ExpressionAttributeNames: { '#name': 'name' },
              ExpressionAttributeValues: { ':name': input.name, ':updatedAt': now },
            },
          },
          ...(lockChanged ? [
            { Delete: { TableName: tableName, Key: { pk: UNIQUE_PARK_PK, sk: oldLockSk }, ...lockCondition } },
            { Put: { TableName: tableName, Item: { pk: UNIQUE_PARK_PK, sk: newLockSk, entityType: 'UNIQUE_PARK', parkId: id }, ConditionExpression: 'attribute_not_exists(pk)' } },
          ] : [
            { ConditionCheck: { TableName: tableName, Key: { pk: UNIQUE_PARK_PK, sk: oldLockSk }, ...lockCondition } },
          ]),
        ],
      }),
    )
  } catch (err) {
    const reasons = cancellationReasons(err)
    if (reasons?.[0]?.Code === 'ConditionalCheckFailed') throw new ParkNotFoundError(`Park ${id} not found`)
    if (lockChanged && reasons?.[2]?.Code === 'ConditionalCheckFailed') throw new ParkConflictError(`Park ${input.name} already exists`)
    throw err
  }
  return toPark({ id, name: input.name })
}

export const deletePark = async (id: string, options?: RepoOptions): Promise<void> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(new GetCommand({ TableName: tableName, Key: { pk: PARK_PK, sk: idSk(id) } }))
  if (!res.Item) throw new ParkNotFoundError(`Park ${id} not found`)
  const existing = res.Item as ParkItem
  const trailCheck = await client.send(
    new QueryCommand({
      TableName: tableName, KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: { ':pk': UNIQUE_TRAIL_PK, ':prefix': `${id}#` }, Limit: 1, ProjectionExpression: 'pk',
    }),
  )
  if ((trailCheck.Items?.length ?? 0) > 0) throw new ParkHasTrailsError(`Park ${id} still has trails`)
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          { Delete: { TableName: tableName, Key: { pk: PARK_PK, sk: idSk(id) }, ConditionExpression: 'attribute_exists(pk)' } },
          { Delete: { TableName: tableName, Key: { pk: UNIQUE_PARK_PK, sk: uniqueParkSk(existing.name) }, ConditionExpression: 'attribute_not_exists(pk) OR parkId = :id', ExpressionAttributeValues: { ':id': id } } },
        ],
      }),
    )
  } catch (err) {
    if (cancellationReasons(err)?.[0]?.Code === 'ConditionalCheckFailed') throw new ParkNotFoundError(`Park ${id} not found`)
  }
}
