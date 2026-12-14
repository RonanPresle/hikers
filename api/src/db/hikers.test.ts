import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import type { DynamoClient } from './client.ts'
import { listHikers } from './hikers.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) send.mockResolvedValueOnce(r)
  return { send, client: { send } as unknown as DynamoClient }
}

const item = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  ({ pk: 'HIKER', sk: `ID#${id}`, entityType: 'HIKER', id, name, occasional: false, hikeCount: 0, ...extra })

test('listHikers queries the HIKER partition and maps items to Hikers', async () => {
  const { send, client } = mockClient({ Items: [item('h1', 'Ronan')] })
  expect(await listHikers('sub-me', { client, tableName: 't' })).toEqual([
    { id: 'h1', name: 'Ronan', occasional: false, hikeCount: 0, linked: false, mine: false },
  ])
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(QueryCommand)
  expect(cmd.input).toEqual({
    TableName: 't',
    KeyConditionExpression: 'pk = :pk',
    ExpressionAttributeValues: { ':pk': 'HIKER' },
    ExclusiveStartKey: undefined,
  })
})

test('listHikers says whether each Hiker is linked and whether it is the caller, without the account', async () => {
  const { client } = mockClient({
    Items: [item('h1', 'Alex', { accountSub: 'sub-other' }), item('h2', 'Ronan', { accountSub: 'sub-me' })],
  })
  const hikers = await listHikers('sub-me', { client, tableName: 't' })
  expect(hikers.map(({ name, linked, mine }) => ({ name, linked, mine }))).toEqual([
    { name: 'Ronan', linked: true, mine: true },
    { name: 'Alex', linked: true, mine: false },
  ])
  expect(JSON.stringify(hikers)).not.toContain('sub-')
})

test('listHikers finds no Hiker of a caller without an account', async () => {
  const { client } = mockClient({ Items: [item('h1', 'Alex', { accountSub: null })] })
  expect((await listHikers(null, { client, tableName: 't' }))[0]).toMatchObject({ linked: false, mine: false })
})

test('listHikers lists regular Hikers first, then the caller, the most Hikes and the name, in French order', async () => {
  const { client } = mockClient({
    Items: [
      item('o1', 'Zoé', { occasional: true }),
      item('h1', 'Éric'),
      item('h2', 'Zack', { hikeCount: 3 }),
      item('h3', 'Yann', { accountSub: 'sub-me' }),
      item('h4', 'eve'),
      item('o2', 'Anne', { occasional: true }),
    ],
  })
  const hikers = await listHikers('sub-me', { client, tableName: 't' })
  expect(hikers.map((h) => h.name)).toEqual(['Yann', 'Zack', 'Éric', 'eve', 'Anne', 'Zoé'])
})

test('listHikers paginates using LastEvaluatedKey', async () => {
  const cursor = { pk: 'HIKER', sk: 'ID#h1' }
  const { send, client } = mockClient(
    { Items: [item('h1', 'Alex')], LastEvaluatedKey: cursor },
    { Items: [item('h2', 'Bea')] },
  )
  expect((await listHikers(null, { client, tableName: 't' })).map((h) => h.id)).toEqual(['h1', 'h2'])
  expect(send.mock.calls[1][0].input.ExclusiveStartKey).toEqual(cursor)
})

test('listHikers returns an empty list when there are no Hikers', async () => {
  const { client } = mockClient({})
  expect(await listHikers(null, { client, tableName: 't' })).toEqual([])
})

test('listHikers rejects a stored item that is not a Hiker instead of returning it', async () => {
  const { client } = mockClient({ Items: [{ pk: 'HIKER', sk: 'ID#h1', id: 'h1', name: 'Alex' }] })
  await expect(listHikers(null, { client, tableName: 't' })).rejects.toThrow(/occasional/)
})
