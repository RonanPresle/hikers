import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { HikerConflictError, type DynamoClient } from './client.ts'
import { createHiker } from './hikers.ts'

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
