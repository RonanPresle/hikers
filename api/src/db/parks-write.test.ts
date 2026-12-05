import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { ParkConflictError, ParkHasTrailsError, ParkNotFoundError, type DynamoClient } from './client.ts'
import { createPark, deletePark, updatePark } from './parks.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) send.mockRejectedValueOnce(r)
    else send.mockResolvedValueOnce(r)
  }
  return { send, client: { send } as unknown as DynamoClient }
}

const parkItem = { pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Mont-Élan' }

const txCanceled = (codes: string[]) =>
  Object.assign(new Error('Transaction cancelled'), { name: 'TransactionCanceledException', CancellationReasons: codes.map((Code) => ({ Code })) })

test('createPark writes park and uniqueness lock in one transaction', async () => {
  const { send, client } = mockClient({})
  const created = await createPark({ name: 'Mont-Élan' }, { client, tableName: 't' })

  expect(created).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    name: 'Mont-Élan',
  })
  expect(send).toHaveBeenCalledTimes(1)
  const txCmd = send.mock.calls[0][0]
  expect(txCmd).toBeInstanceOf(TransactWriteCommand)
  const items = txCmd.input.TransactItems
  expect(items).toEqual([
    {
      Put: {
        TableName: 't',
        Item: {
          pk: 'PARK', sk: `ID#${created.id}`, entityType: 'PARK', id: created.id,
          name: 'Mont-Élan',
          createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
    {
      Put: {
        TableName: 't',
        Item: { pk: 'UNIQUE#PARK', sk: 'mont-elan', entityType: 'UNIQUE_PARK', parkId: created.id },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
  ])
  expect(items[0].Put.Item.createdAt).toBe(items[0].Put.Item.updatedAt)
})

test('createPark maps lock Put condition failure to ParkConflictError', async () => {
  const { client } = mockClient(txCanceled(['None', 'ConditionalCheckFailed']))
  await expect(createPark({ name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toThrow(ParkConflictError)
})

test('createPark rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient(boom)
  await expect(createPark({ name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toBe(boom)
})

test('createPark rethrows TransactionCanceledException when lock Put did not fail', async () => {
  const err = txCanceled(['ConditionalCheckFailed', 'None'])
  const { client } = mockClient(err)
  await expect(createPark({ name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toBe(err)
})

test('updatePark updates park in place with lock ConditionCheck when normalized name is unchanged', async () => {
  const { send, client } = mockClient({ Item: parkItem }, {})
  const updated = await updatePark('p1', { name: 'mont-elan' }, { client, tableName: 't' })

  expect(updated).toEqual({ id: 'p1', name: 'mont-elan' })
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })
  expect(send.mock.calls[1][0]).toBeInstanceOf(TransactWriteCommand)
  expect(send.mock.calls[1][0].input.TransactItems).toEqual([
    {
      Update: {
        TableName: 't',
        Key: { pk: 'PARK', sk: 'ID#p1' },
        ConditionExpression: 'attribute_exists(pk)',
        UpdateExpression: 'SET #name = :name, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#name': 'name' },
        ExpressionAttributeValues: { ':name': 'mont-elan', ':updatedAt': expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) },
      },
    },
    { ConditionCheck: { TableName: 't', Key: { pk: 'UNIQUE#PARK', sk: 'mont-elan' }, ConditionExpression: 'attribute_not_exists(pk) OR parkId = :id', ExpressionAttributeValues: { ':id': 'p1' } } },
  ])
})

test('updatePark throws ParkNotFoundError without writing when park is missing', async () => {
  const { send, client } = mockClient({})
  await expect(updatePark('missing', { name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('updatePark swaps uniqueness locks when normalized name changes', async () => {
  const { send, client } = mockClient({ Item: parkItem }, {})
  const updated = await updatePark('p1', { name: 'Mont-Orignal' }, { client, tableName: 't' })

  expect(updated).toEqual({ id: 'p1', name: 'Mont-Orignal' })
  const items = send.mock.calls[1][0].input.TransactItems
  expect(items).toHaveLength(3)
  expect(items[1]).toEqual({
    Delete: { TableName: 't', Key: { pk: 'UNIQUE#PARK', sk: 'mont-elan' }, ConditionExpression: 'attribute_not_exists(pk) OR parkId = :id', ExpressionAttributeValues: { ':id': 'p1' } },
  })
  expect(items[2]).toEqual({
    Put: { TableName: 't', Item: { pk: 'UNIQUE#PARK', sk: 'mont-orignal', entityType: 'UNIQUE_PARK', parkId: 'p1' }, ConditionExpression: 'attribute_not_exists(pk)' },
  })
})

test('updatePark maps Update condition failure to ParkNotFoundError', async () => {
  const { client } = mockClient({ Item: parkItem }, txCanceled(['ConditionalCheckFailed', 'None']))
  await expect(updatePark('p1', { name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
})

test('updatePark maps new lock Put condition failure to ParkConflictError', async () => {
  const { client } = mockClient({ Item: parkItem }, txCanceled(['None', 'None', 'ConditionalCheckFailed']))
  await expect(updatePark('p1', { name: 'Mont-Orignal' }, { client, tableName: 't' })).rejects.toThrow(ParkConflictError)
})

test('updatePark rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: parkItem }, boom)
  await expect(updatePark('p1', { name: 'Mont-Élan' }, { client, tableName: 't' })).rejects.toBe(boom)
})

test('deletePark checks trails and deletes park and lock in a transaction', async () => {
  const { send, client } = mockClient({ Item: parkItem }, { Items: [] }, {})
  await deletePark('p1', { client, tableName: 't' })

  expect(send).toHaveBeenCalledTimes(3)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })
  expect(send.mock.calls[1][0]).toBeInstanceOf(QueryCommand)
  expect(send.mock.calls[1][0].input).toEqual({
    TableName: 't', KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
    ExpressionAttributeValues: { ':pk': 'UNIQUE#TRAIL', ':prefix': 'p1#' }, Limit: 1, ProjectionExpression: 'pk', ConsistentRead: true,
  })
  expect(send.mock.calls[2][0]).toBeInstanceOf(TransactWriteCommand)
  expect(send.mock.calls[2][0].input.TransactItems).toEqual([
    { Delete: { TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' }, ConditionExpression: 'attribute_exists(pk)' } },
    { Delete: { TableName: 't', Key: { pk: 'UNIQUE#PARK', sk: 'mont-elan' }, ConditionExpression: 'attribute_not_exists(pk) OR parkId = :id', ExpressionAttributeValues: { ':id': 'p1' } } },
  ])
})

test('deletePark throws ParkNotFoundError without querying or writing when park is missing', async () => {
  const { send, client } = mockClient({})
  await expect(deletePark('missing', { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('deletePark throws ParkHasTrailsError without writing when park still has trails', async () => {
  const { send, client } = mockClient({ Item: parkItem }, { Items: [{ pk: 'UNIQUE#TRAIL' }] })
  await expect(deletePark('p1', { client, tableName: 't' })).rejects.toThrow(ParkHasTrailsError)
  expect(send).toHaveBeenCalledTimes(2)
})

test('deletePark maps Delete condition failure to ParkNotFoundError', async () => {
  const { client } = mockClient({ Item: parkItem }, { Items: [] }, txCanceled(['ConditionalCheckFailed', 'None']))
  await expect(deletePark('p1', { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
})

test('deletePark rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: parkItem }, { Items: [] }, boom)
  await expect(deletePark('p1', { client, tableName: 't' })).rejects.toBe(boom)
})
