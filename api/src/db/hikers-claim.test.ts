import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import { HikerAlreadyClaimedError, HikerLinkChangedError, HikerNotFoundError, type DynamoClient } from './client.ts'
import { claimHiker, getMyHiker, unlinkHiker } from './hikers.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) send.mockRejectedValueOnce(r)
    else send.mockResolvedValueOnce(r)
  }
  return { send, client: { send } as unknown as DynamoClient }
}

const storedHiker = (id: string, accountSub?: string) => ({
  Item: { pk: 'HIKER', sk: `ID#${id}`, entityType: 'HIKER', id, name: 'Zoé', occasional: false, hikeCount: 0, ...(accountSub ? { accountSub } : {}) },
})
const accountLock = (hikerId: string) => ({ Item: { pk: 'ACCOUNT#sub-me', sk: 'HIKER', entityType: 'ACCOUNT_HIKER', hikerId } })
const NOW = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/)
const repo = (client: DynamoClient) => ({ client, tableName: 't' })

// The target Hiker takes the account only while no account has it.
const takeTarget = (id: string) => ({
  Update: {
    TableName: 't', Key: { pk: 'HIKER', sk: `ID#${id}` },
    ConditionExpression: 'attribute_exists(pk) AND attribute_not_exists(accountSub)',
    UpdateExpression: 'SET accountSub = :sub, updatedAt = :now',
    ExpressionAttributeValues: { ':sub': 'sub-me', ':now': NOW },
    ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
  },
})

test('claimHiker links an unlinked Hiker to an account with no Hiker, taking the account lock in the same write', async () => {
  const { send, client } = mockClient(storedHiker('h2'), {}, {})
  expect(await claimHiker('h2', 'sub-me', repo(client))).toEqual({
    id: 'h2', name: 'Zoé', occasional: false, hikeCount: 0, linked: true, mine: true,
  })

  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h2' } })
  expect(send.mock.calls[1][0].input).toEqual({ TableName: 't', Key: { pk: 'ACCOUNT#sub-me', sk: 'HIKER' } })
  const cmd = send.mock.calls[2][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  expect(cmd.input.TransactItems).toEqual([
    takeTarget('h2'),
    {
      Put: {
        TableName: 't', Item: { pk: 'ACCOUNT#sub-me', sk: 'HIKER', entityType: 'ACCOUNT_HIKER', hikerId: 'h2' },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    },
  ])
})

test('claimHiker moves the link from the account\'s current Hiker in one write, conditioned on both links being as read', async () => {
  const { send, client } = mockClient(storedHiker('h2'), accountLock('h1'), {})
  expect(await claimHiker('h2', 'sub-me', repo(client))).toMatchObject({ id: 'h2', linked: true, mine: true })

  expect(send.mock.calls[2][0].input.TransactItems).toEqual([
    takeTarget('h2'),
    {
      Update: {
        TableName: 't', Key: { pk: 'ACCOUNT#sub-me', sk: 'HIKER' },
        ConditionExpression: 'hikerId = :oldId',
        UpdateExpression: 'SET hikerId = :id',
        ExpressionAttributeValues: { ':id': 'h2', ':oldId': 'h1' },
      },
    },
    {
      Update: {
        TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' },
        ConditionExpression: 'accountSub = :sub',
        UpdateExpression: 'REMOVE accountSub SET updatedAt = :now',
        ExpressionAttributeValues: { ':sub': 'sub-me', ':now': NOW },
      },
    },
  ])
})

test('claimHiker refuses a Hiker another account has, and a missing Hiker, without writing', async () => {
  const taken = mockClient(storedHiker('h2', 'sub-other'))
  await expect(claimHiker('h2', 'sub-me', repo(taken.client))).rejects.toThrow(HikerAlreadyClaimedError)
  const missing = mockClient({})
  await expect(claimHiker('h2', 'sub-me', repo(missing.client))).rejects.toThrow(HikerNotFoundError)
  expect([taken.send, missing.send].map((send) => send.mock.calls.length)).toEqual([1, 1])
})

test('claimHiker leaves the account\'s own Hiker as it is', async () => {
  const { send, client } = mockClient(storedHiker('h2', 'sub-me'))
  expect(await claimHiker('h2', 'sub-me', repo(client))).toMatchObject({ id: 'h2', linked: true, mine: true })
  expect(send).toHaveBeenCalledTimes(1)
})

// A cancelled write gives one reason per TransactItem, in order; a failed condition on the target returns what it saw.
const txCanceled = (codes: string[], targetSeen?: Record<string, unknown>) =>
  Object.assign(new Error('Transaction cancelled'), {
    name: 'TransactionCanceledException',
    CancellationReasons: codes.map((Code, i) => (i === 0 && targetSeen ? { Code, Item: targetSeen } : { Code })),
  })
const claimRacing = (lock: object, cancelled: Error) => claimHiker('h2', 'sub-me', repo(mockClient(storedHiker('h2'), lock, cancelled).client))

test('claimHiker refuses a Hiker another account claimed just before the write', async () => {
  // Two accounts claiming the same Hiker: the second write finds accountSub set (in DynamoDB's wire format).
  const seen = { id: { S: 'h2' }, accountSub: { S: 'sub-other' } }
  await expect(claimRacing({}, txCanceled(['ConditionalCheckFailed', 'None'], seen))).rejects.toThrow(HikerAlreadyClaimedError)
  await expect(claimRacing(accountLock('h1'), txCanceled(['ConditionalCheckFailed', 'None', 'None'], seen))).rejects.toThrow(HikerAlreadyClaimedError)
})

test('claimHiker reports a Hiker removed just before the write', async () => {
  await expect(claimRacing({}, txCanceled(['ConditionalCheckFailed', 'None']))).rejects.toThrow(HikerNotFoundError)
})

test.each([
  ['a first claim, when the account took another Hiker meanwhile (lock put)', {}, ['None', 'ConditionalCheckFailed']],
  ['a move, when the account moved its link meanwhile (lock update)', accountLock('h1'), ['None', 'ConditionalCheckFailed', 'None']],
  ['a move, when the old Hiker lost the account meanwhile', accountLock('h1'), ['None', 'None', 'ConditionalCheckFailed']],
  ['a write racing another transaction on the same items', accountLock('h1'), ['TransactionConflict', 'None', 'None']],
])('claimHiker refuses %s, so two claims by one account cannot both succeed', async (_case, lock, codes) => {
  await expect(claimRacing(lock, txCanceled(codes))).rejects.toThrow(HikerLinkChangedError)
})

test('claimHiker refuses a claim of the same Hiker the same account won meanwhile', async () => {
  const seen = { id: { S: 'h2' }, accountSub: { S: 'sub-me' } }
  await expect(claimRacing({}, txCanceled(['ConditionalCheckFailed', 'ConditionalCheckFailed'], seen))).rejects.toThrow(HikerLinkChangedError)
})

test('claimHiker rethrows any other failure', async () => {
  const boom = new Error('Dynamo unavailable')
  await expect(claimRacing({}, boom)).rejects.toBe(boom)
})

test('getMyHiker returns the Hiker the account lock points at, as the account sees it', async () => {
  const { send, client } = mockClient(accountLock('h1'), storedHiker('h1', 'sub-me'))
  expect(await getMyHiker('sub-me', repo(client))).toEqual({ id: 'h1', name: 'Zoé', occasional: false, hikeCount: 0, linked: true, mine: true })
  expect(send.mock.calls.map(([cmd]) => cmd.input)).toEqual([
    { TableName: 't', Key: { pk: 'ACCOUNT#sub-me', sk: 'HIKER' } },
    { TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' } },
  ])
})

test('getMyHiker returns null for an account with no Hiker', async () => {
  const { send, client } = mockClient({})
  expect(await getMyHiker('sub-me', repo(client))).toBeNull()
  expect(send).toHaveBeenCalledTimes(1)
})

test('unlinkHiker frees a claimed Hiker and its account in one write, conditioned on the link being as read', async () => {
  const { send, client } = mockClient(storedHiker('h1', 'sub-other'), {})
  expect(await unlinkHiker('h1', repo(client))).toEqual({ id: 'h1', name: 'Zoé', occasional: false, hikeCount: 0, linked: false, mine: false })

  expect(send.mock.calls[0][0].input).toEqual({ TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' } })
  const cmd = send.mock.calls[1][0]
  expect(cmd).toBeInstanceOf(TransactWriteCommand)
  expect(cmd.input.TransactItems).toEqual([
    {
      Update: {
        TableName: 't', Key: { pk: 'HIKER', sk: 'ID#h1' },
        ConditionExpression: 'accountSub = :sub',
        UpdateExpression: 'REMOVE accountSub SET updatedAt = :now',
        ExpressionAttributeValues: { ':sub': 'sub-other', ':now': NOW },
        ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      },
    },
    { Delete: { TableName: 't', Key: { pk: 'ACCOUNT#sub-other', sk: 'HIKER' }, ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': 'h1' } } },
  ])
})

test('unlinkHiker leaves an unlinked Hiker as it is, and refuses a missing Hiker, without writing', async () => {
  const unlinked = mockClient(storedHiker('h1'))
  expect(await unlinkHiker('h1', repo(unlinked.client))).toMatchObject({ id: 'h1', linked: false, mine: false })
  const missing = mockClient({})
  await expect(unlinkHiker('h1', repo(missing.client))).rejects.toThrow(HikerNotFoundError)
  expect([unlinked.send, missing.send].map((send) => send.mock.calls.length)).toEqual([1, 1])
})

const unlinkRacing = (cancelled: Error) => unlinkHiker('h1', repo(mockClient(storedHiker('h1', 'sub-me'), cancelled).client))

test('unlinkHiker reports a Hiker removed just before the write', async () => {
  await expect(unlinkRacing(txCanceled(['ConditionalCheckFailed', 'None']))).rejects.toThrow(HikerNotFoundError)
})

test('unlinkHiker leaves alone a Hiker another Editor unlinked just before the write', async () => {
  const seen = { id: { S: 'h1' } }
  expect(await unlinkRacing(txCanceled(['ConditionalCheckFailed', 'ConditionalCheckFailed'], seen))).toMatchObject({ id: 'h1', linked: false })
})

test.each([
  ['the Hiker went to another account meanwhile', ['ConditionalCheckFailed', 'None'], { id: { S: 'h1' }, accountSub: { S: 'sub-other' } }],
  ['the account moved its link meanwhile (lock)', ['None', 'ConditionalCheckFailed'], undefined],
  ['a claim or removal ran on the same items at once', ['TransactionConflict', 'None'], undefined],
])('unlinkHiker refuses an unlink when %s', async (_case, codes, seen) => {
  await expect(unlinkRacing(txCanceled(codes, seen))).rejects.toThrow(HikerLinkChangedError)
})

test('unlinkHiker rethrows any other failure', async () => {
  const boom = new Error('Dynamo unavailable')
  await expect(unlinkRacing(boom)).rejects.toBe(boom)
})
