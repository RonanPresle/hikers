import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { ParkNotFoundError, TrailConflictError, TrailNotFoundError, type DynamoClient } from './client.ts'
import { createTrail, deleteTrail, updateTrail } from './trails.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) send.mockRejectedValueOnce(r)
    else send.mockResolvedValueOnce(r)
  }
  return { send, client: { send } as unknown as DynamoClient }
}

const input = { name: 'Sentier Élan', parkId: 'p1', lengthKm: 5.2, elevationGainM: 180 }
const parkItem = { pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Mont-Tremblant' }
const trailItem = { pk: 'TRAIL', sk: 'ID#t1', id: 't1', name: 'Sentier Élan', parkId: 'p1', lengthKm: 5.2 }
const txCanceled = (codes: string[]) =>
  Object.assign(new Error('Transaction cancelled'), { name: 'TransactionCanceledException', CancellationReasons: codes.map((Code) => ({ Code })) })

test('createTrail writes park check, trail, and uniqueness lock in one transaction', async () => {
  const { send, client } = mockClient({ Item: parkItem }, {})
  const created = await createTrail(input, { client, tableName: 't' })

  expect(created).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    name: 'Sentier Élan', parkId: 'p1', parkName: 'Mont-Tremblant', lengthKm: 5.2, elevationGainM: 180,
  })
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })

  const txCmd = send.mock.calls[1][0]
  expect(txCmd).toBeInstanceOf(TransactWriteCommand)
  const items = txCmd.input.TransactItems
  expect(items).toEqual([
    { ConditionCheck: { TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' }, ConditionExpression: 'attribute_exists(pk)' } },
    {
      Put: {
        TableName: 't',
        Item: {
          pk: 'TRAIL', sk: `ID#${created.id}`, entityType: 'TRAIL', id: created.id,
          name: 'Sentier Élan', parkId: 'p1', lengthKm: 5.2, elevationGainM: 180,
          createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
    { Put: { TableName: 't', Item: { pk: 'UNIQUE#TRAIL', sk: 'p1#sentier elan', entityType: 'UNIQUE_TRAIL', trailId: created.id }, ConditionExpression: 'attribute_not_exists(pk)' } },
  ])
  expect(items[1].Put.Item.createdAt).toBe(items[1].Put.Item.updatedAt)
})

test('createTrail throws ParkNotFoundError without writing when park is missing', async () => {
  const { send, client } = mockClient({})
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('createTrail maps park ConditionCheck failure to ParkNotFoundError', async () => {
  const { client } = mockClient({ Item: parkItem }, txCanceled(['ConditionalCheckFailed', 'None', 'None']))
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
})

test('createTrail maps lock Put condition failure to TrailConflictError', async () => {
  const { client } = mockClient({ Item: parkItem }, txCanceled(['None', 'None', 'ConditionalCheckFailed']))
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(TrailConflictError)
})

test('createTrail rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: parkItem }, boom)
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toBe(boom)
})

test('deleteTrail reads raw trail and deletes trail and uniqueness lock in a transaction', async () => {
  const { send, client } = mockClient({ Item: trailItem }, {})
  await deleteTrail('t1', { client, tableName: 't' })
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'TRAIL', sk: 'ID#t1' } })
  expect(send.mock.calls[1][0]).toBeInstanceOf(TransactWriteCommand)
  expect(send.mock.calls[1][0].input.TransactItems).toEqual([
    { Delete: { TableName: 't', Key: { pk: 'TRAIL', sk: 'ID#t1' }, ConditionExpression: 'attribute_exists(pk)' } },
    { Delete: { TableName: 't', Key: { pk: 'UNIQUE#TRAIL', sk: 'p1#sentier elan' }, ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': 't1' } } },
  ])
})

test('deleteTrail throws TrailNotFoundError without writing when trail is missing', async () => {
  const { send, client } = mockClient({})
  await expect(deleteTrail('missing', { client, tableName: 't' })).rejects.toThrow(TrailNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('deleteTrail maps Delete condition failure to TrailNotFoundError', async () => {
  const { client } = mockClient({ Item: trailItem }, txCanceled(['ConditionalCheckFailed', 'None']))
  await expect(deleteTrail('t1', { client, tableName: 't' })).rejects.toThrow(TrailNotFoundError)
})

test('deleteTrail rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: trailItem }, boom)
  await expect(deleteTrail('t1', { client, tableName: 't' })).rejects.toBe(boom)
})

test('updateTrail updates trail in place with park check and returns updated trail', async () => {
  const updatedInput = { name: 'Sentier Élan', parkId: 'p1', lengthKm: 7.5, elevationGainM: 250 }
  const { send, client } = mockClient({ Item: trailItem }, { Item: parkItem }, {})
  const updated = await updateTrail('t1', updatedInput, { client, tableName: 't' })

  expect(updated).toEqual({
    id: 't1', name: 'Sentier Élan', parkId: 'p1', parkName: 'Mont-Tremblant', lengthKm: 7.5, elevationGainM: 250,
  })
  expect(send).toHaveBeenCalledTimes(3)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'TRAIL', sk: 'ID#t1' } })
  expect(send.mock.calls[1][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[1][0].input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })
  expect(send.mock.calls[2][0]).toBeInstanceOf(TransactWriteCommand)
  expect(send.mock.calls[2][0].input.TransactItems).toEqual([
    { ConditionCheck: { TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' }, ConditionExpression: 'attribute_exists(pk)' } },
    {
      Update: {
        TableName: 't',
        Key: { pk: 'TRAIL', sk: 'ID#t1' },
        ConditionExpression: 'attribute_exists(pk)',
        UpdateExpression: 'SET #name = :name, parkId = :parkId, lengthKm = :lengthKm, elevationGainM = :elevationGainM, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#name': 'name' },
        ExpressionAttributeValues: {
          ':name': 'Sentier Élan', ':parkId': 'p1', ':lengthKm': 7.5, ':elevationGainM': 250,
          ':updatedAt': expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
      },
    },
    { ConditionCheck: { TableName: 't', Key: { pk: 'UNIQUE#TRAIL', sk: 'p1#sentier elan' }, ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': 't1' } } },
  ])
})

test('updateTrail throws TrailNotFoundError without writing when trail is missing', async () => {
  const { send, client } = mockClient({})
  await expect(updateTrail('missing', input, { client, tableName: 't' })).rejects.toThrow(TrailNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('updateTrail throws ParkNotFoundError without writing when target park is missing', async () => {
  const { send, client } = mockClient({ Item: trailItem }, {})
  await expect(updateTrail('t1', input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
  expect(send).toHaveBeenCalledTimes(2)
})

test('updateTrail swaps uniqueness locks when trail name or park changes', async () => {
  const movedInput = { name: 'Sentier Orignal', parkId: 'p2', lengthKm: 5.2, elevationGainM: null }
  const park2 = { pk: 'PARK', sk: 'ID#p2', id: 'p2', name: 'Jacques-Cartier' }
  const { send, client } = mockClient({ Item: trailItem }, { Item: park2 }, {})
  const updated = await updateTrail('t1', movedInput, { client, tableName: 't' })

  expect(updated).toEqual({
    id: 't1', name: 'Sentier Orignal', parkId: 'p2', parkName: 'Jacques-Cartier', lengthKm: 5.2, elevationGainM: null,
  })
  const items = send.mock.calls[2][0].input.TransactItems
  expect(items).toHaveLength(4)
  expect(items[2]).toEqual({
    Delete: {
      TableName: 't', Key: { pk: 'UNIQUE#TRAIL', sk: 'p1#sentier elan' },
      ConditionExpression: 'trailId = :id', ExpressionAttributeValues: { ':id': 't1' },
    },
  })
  expect(items[3]).toEqual({
    Put: {
      TableName: 't',
      Item: { pk: 'UNIQUE#TRAIL', sk: 'p2#sentier orignal', entityType: 'UNIQUE_TRAIL', trailId: 't1' },
      ConditionExpression: 'attribute_not_exists(pk)',
    },
  })
})

test('updateTrail skips lock swap when normalized uniqueness key is unchanged', async () => {
  const { send, client } = mockClient({ Item: trailItem }, { Item: parkItem }, {})
  await updateTrail('t1', { ...input, name: 'sentier elan' }, { client, tableName: 't' })
  const items = send.mock.calls[2][0].input.TransactItems
  expect(items).toHaveLength(3)
  expect(items[2]).toHaveProperty('ConditionCheck')
})

test('updateTrail maps park ConditionCheck failure to ParkNotFoundError', async () => {
  const { client } = mockClient({ Item: trailItem }, { Item: parkItem }, txCanceled(['ConditionalCheckFailed', 'None']))
  await expect(updateTrail('t1', input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
})

test('updateTrail maps Update condition failure to TrailNotFoundError', async () => {
  const { client } = mockClient({ Item: trailItem }, { Item: parkItem }, txCanceled(['None', 'ConditionalCheckFailed']))
  await expect(updateTrail('t1', input, { client, tableName: 't' })).rejects.toThrow(TrailNotFoundError)
})

test('updateTrail maps new lock Put condition failure to TrailConflictError', async () => {
  const { client } = mockClient({ Item: trailItem }, { Item: parkItem }, txCanceled(['None', 'None', 'None', 'ConditionalCheckFailed']))
  await expect(updateTrail('t1', { ...input, name: 'Sentier Orignal' }, { client, tableName: 't' })).rejects.toThrow(TrailConflictError)
})

test('updateTrail rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: trailItem }, { Item: parkItem }, boom)
  await expect(updateTrail('t1', input, { client, tableName: 't' })).rejects.toBe(boom)
})
