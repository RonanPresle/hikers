import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { ParkConflictError, type DynamoClient } from './client.ts'
import { createPark } from './parks.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) send.mockRejectedValueOnce(r)
    else send.mockResolvedValueOnce(r)
  }
  return { send, client: { send } as unknown as DynamoClient }
}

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
