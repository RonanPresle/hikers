import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import type { DynamoClient } from './client.ts'
import { getPark, listParks } from './parks.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) send.mockResolvedValueOnce(r)
  return { send, client: { send } as unknown as DynamoClient }
}

test('listParks queries PARK partition and maps items to Park', async () => {
  const { send, client } = mockClient({
    Items: [{ pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Mont-Tremblant' }],
  })
  const parks = await listParks({ client, tableName: 't' })
  expect(parks).toEqual([{ id: 'p1', name: 'Mont-Tremblant' }])
  expect(send).toHaveBeenCalledTimes(1)
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(QueryCommand)
  expect(cmd.input).toEqual({
    TableName: 't',
    KeyConditionExpression: 'pk = :pk',
    ExpressionAttributeValues: { ':pk': 'PARK' },
    ExclusiveStartKey: undefined,
  })
})

test('listParks paginates using LastEvaluatedKey', async () => {
  const cursor = { pk: 'PARK', sk: 'ID#p1' }
  const { send, client } = mockClient(
    { Items: [{ id: 'p1', name: 'Park 1' }], LastEvaluatedKey: cursor },
    { Items: [{ id: 'p2', name: 'Park 2' }] },
  )
  const parks = await listParks({ client, tableName: 't' })
  expect(parks).toEqual([
    { id: 'p1', name: 'Park 1' },
    { id: 'p2', name: 'Park 2' },
  ])
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[1][0].input.ExclusiveStartKey).toEqual(cursor)
})

test('listParks returns empty array when no items are returned', async () => {
  const { client } = mockClient({})
  expect(await listParks({ client, tableName: 't' })).toEqual([])
})

test('getPark fetches park by pk and ID#id sk', async () => {
  const { send, client } = mockClient({ Item: { pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Oka' } })
  expect(await getPark('p1', { client, tableName: 't' })).toEqual({ id: 'p1', name: 'Oka' })
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(GetCommand)
  expect(cmd.input).toEqual({ TableName: 't', Key: { pk: 'PARK', sk: 'ID#p1' } })
})

test('getPark returns null when item is missing', async () => {
  const { client } = mockClient({})
  expect(await getPark('missing', { client, tableName: 't' })).toBeNull()
})

test('listParks rejects a stored item that is not a Park instead of returning it', async () => {
  const { client } = mockClient({ Items: [{ pk: 'PARK', sk: 'ID#p1', id: 'p1' }] })
  await expect(listParks({ client, tableName: 't' })).rejects.toThrow(/name/)
})
