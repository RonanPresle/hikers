import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { HikerChangedError, HikerConflictError, HikerNotFoundError, HikerOnHikesError, type DynamoClient } from './client.ts'
import { createHiker, deleteHiker } from './hikers.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) send.mockRejectedValueOnce(r)
    else send.mockResolvedValueOnce(r)
  }
  return { send, client: { send } as unknown as DynamoClient }
}

const txCanceled = (codes: string[], items: Array<Record<string, unknown> | undefined> = []) =>
  Object.assign(new Error('Transaction cancelled'), {
    name: 'TransactionCanceledException',
    CancellationReasons: codes.map((Code, i) => (items[i] ? { Code, Item: items[i] } : { Code })),
  })

const storedHiker = (hikeCount: number) => ({
  Item: { pk: 'HIKER', sk: 'ID#h1', entityType: 'HIKER', id: 'h1', name: 'Zoé Côté', occasional: false, hikeCount },
})

test('createHiker writes a regular, unlinked Hiker with no Hikes and its name lock in one transaction', async () => {
  const { send, client } = mockClient({})
  const created = await createHiker({ name: 'Zoé Côté' }, { client, tableName: 't' })

  expect(created).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    name: 'Zoé Côté',
    occasional: false, hikeCount: 0, linked: false, mine: false,
  })
  expect(send).toHaveBeenCalledTimes(1)
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  const items = cmd.input.TransactItems
  expect(items).toEqual([
    {
      Put: {
        TableName: 't',
        Item: {
          pk: 'HIKER', sk: `ID#${created.id}`, entityType: 'HIKER', id: created.id, name: 'Zoé Côté',
          occasional: false, hikeCount: 0,
          createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
    {
      Put: {
        TableName: 't',
        Item: { pk: 'UNIQUE#HIKER', sk: 'zoe cote', entityType: 'UNIQUE_HIKER', hikerId: created.id },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
  ])
  expect(items[0].Put.Item.createdAt).toBe(items[0].Put.Item.updatedAt)
})

test('createHiker refuses a name another Hiker already has, ignoring case, accents and spaces', async () => {
  const { client } = mockClient(txCanceled(['None', 'ConditionalCheckFailed']))
  await expect(createHiker({ name: 'ZOE' }, { client, tableName: 't' })).rejects.toThrow(HikerConflictError)
})

test('createHiker rethrows any other failure', async () => {
  const idClash = txCanceled(['ConditionalCheckFailed', 'None'])
  await expect(createHiker({ name: 'Zoé' }, { client: mockClient(idClash).client, tableName: 't' })).rejects.toBe(idClash)
  const boom = new Error('Dynamo unavailable')
  await expect(createHiker({ name: 'Zoé' }, { client: mockClient(boom).client, tableName: 't' })).rejects.toBe(boom)
})

test('deleteHiker removes a Hiker on no Hike and its name lock in one write conditioned on hikeCount = 0', async () => {
  const { send, client } = mockClient(storedHiker(0), {})
  await deleteHiker('h1', { client, tableName: 't' })

  expect(send).toHaveBeenCalledTimes(2)
  const cmd = send.mock.calls[1][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  expect(cmd.input.TransactItems).toEqual([
    {
      Delete: {
        TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' },
        ConditionExpression: 'attribute_exists(pk) AND hikeCount = :zero',
        ExpressionAttributeValues: { ':zero': 0 },
        ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      },
    },
    {
      Delete: {
        TableName: 't', Key: { pk: 'UNIQUE#HIKER', sk: 'zoe cote' },
        ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': 'h1' },
      },
    },
  ])
})

test('deleteHiker refuses a Hiker who is on Hikes, with their count, and writes nothing', async () => {
  const { send, client } = mockClient(storedHiker(2))
  const refusal = deleteHiker('h1', { client, tableName: 't' })
  await expect(refusal).rejects.toThrow(HikerOnHikesError)
  await expect(refusal).rejects.toMatchObject({ hikeCount: 2 })
  expect(send).toHaveBeenCalledTimes(1)
})

test('deleteHiker refuses a Hiker put on a Hike just before the write, with the count the write saw', async () => {
  // A failed condition returns the item in DynamoDB's wire format: the document client doesn't convert errors.
  const { client } = mockClient(storedHiker(0), txCanceled(['ConditionalCheckFailed', 'None'], [{ hikeCount: { N: '1' } }]))
  await expect(deleteHiker('h1', { client, tableName: 't' })).rejects.toMatchObject({ name: 'HikerOnHikesError', hikeCount: 1 })
})

test('deleteHiker reports a Hiker that is missing, or removed just before the write', async () => {
  await expect(deleteHiker('h1', { client: mockClient({}).client, tableName: 't' })).rejects.toThrow(HikerNotFoundError)
  const gone = mockClient(storedHiker(0), txCanceled(['ConditionalCheckFailed', 'None']))
  await expect(deleteHiker('h1', { client: gone.client, tableName: 't' })).rejects.toThrow(HikerNotFoundError)
})

test('deleteHiker refuses a Hiker renamed or locked by another write since it was read, instead of failing', async () => {
  const renamed = mockClient(storedHiker(0), txCanceled(['None', 'ConditionalCheckFailed']))
  await expect(deleteHiker('h1', { client: renamed.client, tableName: 't' })).rejects.toThrow(HikerChangedError)
  const busy = mockClient(storedHiker(0), txCanceled(['None', 'TransactionConflict']))
  await expect(deleteHiker('h1', { client: busy.client, tableName: 't' })).rejects.toThrow(HikerChangedError)
})

test('deleteHiker rethrows any other failure', async () => {
  const boom = new Error('Dynamo unavailable')
  await expect(deleteHiker('h1', { client: mockClient(storedHiker(0), boom).client, tableName: 't' })).rejects.toBe(boom)
})
