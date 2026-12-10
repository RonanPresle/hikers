import { TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { HikerChangedError, HikerConflictError, HikerLinkChangedError, HikerNotFoundError, HikerOnHikesError, type DynamoClient } from './client.ts'
import { createHiker, deleteHiker, renameHiker, setHikerOccasional } from './hikers.ts'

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

test('deleteHiker removes an unlinked Hiker on no Hike and its name lock in one write conditioned on hikeCount = 0 and no account', async () => {
  const { send, client } = mockClient(storedHiker(0), {})
  await deleteHiker('h1', { client, tableName: 't' })

  expect(send).toHaveBeenCalledTimes(2)
  const cmd = send.mock.calls[1][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  expect(cmd.input.TransactItems).toEqual([
    {
      Delete: {
        TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' },
        ConditionExpression: 'attribute_exists(pk) AND hikeCount = :zero AND attribute_not_exists(accountSub)',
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

test('deleteHiker removes a claimed Hiker with its account lock in the same write, so the account can claim another', async () => {
  const { send, client } = mockClient({ Item: { ...storedHiker(0).Item, accountSub: 'sub-1' } }, {})
  await deleteHiker('h1', { client, tableName: 't' })

  const items = send.mock.calls[1][0].input.TransactItems
  expect(items[0].Delete).toMatchObject({
    ConditionExpression: 'attribute_exists(pk) AND hikeCount = :zero AND accountSub = :sub',
    ExpressionAttributeValues: { ':zero': 0, ':sub': 'sub-1' },
  })
  expect(items.slice(1)).toEqual([
    { Delete: { TableName: 't', Key: { pk: 'UNIQUE#HIKER', sk: 'zoe cote' }, ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': 'h1' } } },
    { Delete: { TableName: 't', Key: { pk: 'ACCOUNT#sub-1', sk: 'HIKER' }, ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': 'h1' } } },
  ])
})

test('deleteHiker refuses a Hiker whose link changed just before the write, rather than leave an account lock behind', async () => {
  const claimed = txCanceled(['ConditionalCheckFailed', 'None'], [{ hikeCount: { N: '0' }, accountSub: { S: 'sub-2' } }])
  await expect(deleteHiker('h1', { client: mockClient(storedHiker(0), claimed).client, tableName: 't' })).rejects.toThrow(HikerLinkChangedError)
})

test('deleteHiker refuses a claimed Hiker whose account lock moved or went just before the write, instead of failing', async () => {
  const lockMoved = txCanceled(['None', 'None', 'ConditionalCheckFailed'])
  const claimed = mockClient({ Item: { ...storedHiker(0).Item, accountSub: 'sub-1' } }, lockMoved)
  await expect(deleteHiker('h1', { client: claimed.client, tableName: 't' })).rejects.toThrow(HikerLinkChangedError)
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

const lockGuard = { ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': 'h1' } }

test('renameHiker renames the Hiker and moves its name lock in one transaction, conditioned on the name it read', async () => {
  const stored = { Item: { ...storedHiker(3).Item, occasional: true, accountSub: 'sub-1' } }
  const { send, client } = mockClient(stored, {})
  const renamed = await renameHiker('h1', { name: 'Zoé Tremblay' }, 'sub-1', { client, tableName: 't' })

  expect(renamed).toEqual({ id: 'h1', name: 'Zoé Tremblay', occasional: true, hikeCount: 3, linked: true, mine: true })
  const cmd = send.mock.calls[1][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  expect(cmd.input.TransactItems).toEqual([
    {
      Update: {
        TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' }, ConditionExpression: 'attribute_exists(pk) AND #name = :oldName',
        UpdateExpression: 'SET #name = :name, updatedAt = :updatedAt', ExpressionAttributeNames: { '#name': 'name' },
        ExpressionAttributeValues: { ':name': 'Zoé Tremblay', ':oldName': 'Zoé Côté', ':updatedAt': expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) },
        ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      },
    },
    { Delete: { TableName: 't', Key: { pk: 'UNIQUE#HIKER', sk: 'zoe cote' }, ...lockGuard } },
    {
      Put: {
        TableName: 't', Item: { pk: 'UNIQUE#HIKER', sk: 'zoe tremblay', entityType: 'UNIQUE_HIKER', hikerId: 'h1' },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
  ])
})

test('renameHiker keeps the lock when only the case or accents change, and checks it is still theirs', async () => {
  const { send, client } = mockClient(storedHiker(0), {})
  const renamed = await renameHiker('h1', { name: 'ZOE COTE' }, null, { client, tableName: 't' })

  expect(renamed).toMatchObject({ name: 'ZOE COTE', mine: false })
  const items = send.mock.calls[1][0].input.TransactItems
  expect(items).toHaveLength(2)
  expect(items[1]).toEqual({ ConditionCheck: { TableName: 't', Key: { pk: 'UNIQUE#HIKER', sk: 'zoe cote' }, ...lockGuard } })
})

test('renameHiker refuses a name another Hiker already has', async () => {
  const { client } = mockClient(storedHiker(0), txCanceled(['None', 'None', 'ConditionalCheckFailed']))
  await expect(renameHiker('h1', { name: 'Léa' }, null, { client, tableName: 't' })).rejects.toThrow(HikerConflictError)
})

test('renameHiker reports a Hiker that is missing, or removed just before the write', async () => {
  await expect(renameHiker('h1', { name: 'Léa' }, null, { client: mockClient({}).client, tableName: 't' })).rejects.toThrow(HikerNotFoundError)
  const gone = mockClient(storedHiker(0), txCanceled(['ConditionalCheckFailed', 'None', 'None']))
  await expect(renameHiker('h1', { name: 'Léa' }, null, { client: gone.client, tableName: 't' })).rejects.toThrow(HikerNotFoundError)
})

test('renameHiker refuses when another write renamed the Hiker, or moved its lock, since it was read', async () => {
  const refusals = [
    txCanceled(['ConditionalCheckFailed', 'None', 'None'], [{ name: { S: 'Zoé Gagnon' } }]),
    txCanceled(['None', 'ConditionalCheckFailed', 'None']),
    txCanceled(['TransactionConflict', 'None', 'None']),
  ]
  for (const refusal of refusals) {
    const { client } = mockClient(storedHiker(0), refusal)
    await expect(renameHiker('h1', { name: 'Léa' }, null, { client, tableName: 't' })).rejects.toThrow(HikerChangedError)
  }
  const caseOnly = mockClient(storedHiker(0), txCanceled(['None', 'ConditionalCheckFailed']))
  await expect(renameHiker('h1', { name: 'ZOE COTE' }, null, { client: caseOnly.client, tableName: 't' })).rejects.toThrow(HikerChangedError)
})

test('renameHiker rethrows any other failure', async () => {
  const boom = new Error('Dynamo unavailable')
  await expect(renameHiker('h1', { name: 'Léa' }, null, { client: mockClient(storedHiker(0), boom).client, tableName: 't' })).rejects.toBe(boom)
})

test('setHikerOccasional marks an existing Hiker occasional and returns it as the caller sees it', async () => {
  const { send, client } = mockClient({ Attributes: { ...storedHiker(4).Item, occasional: true, accountSub: 'sub-1' } })
  const marked = await setHikerOccasional('h1', true, 'sub-1', { client, tableName: 't' })

  expect(marked).toEqual({ id: 'h1', name: 'Zoé Côté', occasional: true, hikeCount: 4, linked: true, mine: true })
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(UpdateCommand)
  expect(cmd.input).toEqual({
    TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' }, ConditionExpression: 'attribute_exists(pk)',
    UpdateExpression: 'SET occasional = :occasional, updatedAt = :updatedAt',
    ExpressionAttributeValues: { ':occasional': true, ':updatedAt': expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) },
    ReturnValues: 'ALL_NEW',
  })
})

test('setHikerOccasional makes a Hiker regular again', async () => {
  const { send, client } = mockClient({ Attributes: storedHiker(0).Item })
  expect(await setHikerOccasional('h1', false, null, { client, tableName: 't' })).toMatchObject({ occasional: false, mine: false })
  expect(send.mock.calls[0][0].input.ExpressionAttributeValues).toMatchObject({ ':occasional': false })
})

test('setHikerOccasional reports a missing Hiker, and rethrows any other failure', async () => {
  const missing = Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' })
  await expect(setHikerOccasional('h1', true, null, { client: mockClient(missing).client, tableName: 't' })).rejects.toThrow(HikerNotFoundError)
  const boom = new Error('Dynamo unavailable')
  await expect(setHikerOccasional('h1', true, null, { client: mockClient(boom).client, tableName: 't' })).rejects.toBe(boom)
})
