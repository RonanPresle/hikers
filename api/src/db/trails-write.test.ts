import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { ParkNotFoundError, TrailConflictError, type DynamoClient } from './client.ts'
import { createTrail } from './trails.ts'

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
const txCanceled = (codes: string[]) =>
  Object.assign(new Error('Transaction cancelled'), {
    name: 'TransactionCanceledException',
    CancellationReasons: codes.map((Code) => ({ Code })),
  })

test('createTrail writes park check, trail, and uniqueness lock in one transaction', async () => {
  const { send, client } = mockClient({ Item: parkItem }, {})
  const created = await createTrail(input, { client, tableName: 't' })

  expect(created).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    name: 'Sentier Élan',
    parkId: 'p1',
    parkName: 'Mont-Tremblant',
    lengthKm: 5.2,
    elevationGainM: 180,
  })
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })

  const txCmd = send.mock.calls[1][0]
  expect(txCmd).toBeInstanceOf(TransactWriteCommand)
  const items = txCmd.input.TransactItems
  expect(items).toHaveLength(3)
  expect(items[0]).toEqual({
    ConditionCheck: {
      TableName: 't',
      Key: { pk: 'PARK', sk: 'ID#p1' },
      ConditionExpression: 'attribute_exists(pk)',
    },
  })
  expect(items[1]).toEqual({
    Put: {
      TableName: 't',
      Item: {
        pk: 'TRAIL',
        sk: `ID#${created.id}`,
        entityType: 'TRAIL',
        id: created.id,
        name: 'Sentier Élan',
        parkId: 'p1',
        lengthKm: 5.2,
        elevationGainM: 180,
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      },
      ConditionExpression: 'attribute_not_exists(pk)',
    },
  })
  expect(items[1].Put.Item.createdAt).toBe(items[1].Put.Item.updatedAt)
  expect(items[2]).toEqual({
    Put: {
      TableName: 't',
      Item: {
        pk: 'UNIQUE#TRAIL',
        sk: 'p1#sentier elan',
        entityType: 'UNIQUE_TRAIL',
        trailId: created.id,
      },
      ConditionExpression: 'attribute_not_exists(pk)',
    },
  })
})

test('createTrail throws ParkNotFoundError without writing when park is missing', async () => {
  const { send, client } = mockClient({})
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
  expect(send).toHaveBeenCalledTimes(1)
})

test('createTrail maps park ConditionCheck failure to ParkNotFoundError', async () => {
  const { client } = mockClient(
    { Item: parkItem },
    txCanceled(['ConditionalCheckFailed', 'None', 'None']),
  )
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(ParkNotFoundError)
})

test('createTrail maps lock Put condition failure to TrailConflictError', async () => {
  const { client } = mockClient(
    { Item: parkItem },
    txCanceled(['None', 'None', 'ConditionalCheckFailed']),
  )
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toThrow(TrailConflictError)
})

test('createTrail rethrows unexpected transaction errors', async () => {
  const boom = new Error('Dynamo unavailable')
  const { client } = mockClient({ Item: parkItem }, boom)
  await expect(createTrail(input, { client, tableName: 't' })).rejects.toBe(boom)
})
