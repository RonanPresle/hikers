import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import type { DynamoClient } from './client.ts'
import { getTrail, listTrails } from './trails.ts'

const mockClient = (...responses: unknown[]) => {
  const send = vi.fn()
  for (const r of responses) send.mockResolvedValueOnce(r)
  return { send, client: { send } as unknown as DynamoClient }
}

test('listTrails queries TRAIL partition and resolves parkName via listParks', async () => {
  const { send, client } = mockClient(
    {
      Items: [
        {
          pk: 'TRAIL',
          sk: 'ID#t1',
          id: 't1',
          name: 'Centennial',
          parkId: 'p1',
          lengthKm: 5.2,
          elevationGainM: 180,
        },
      ],
    },
    { Items: [{ pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Mont-Tremblant' }] },
  )
  const trails = await listTrails({ client, tableName: 't' })
  expect(trails).toEqual([
    {
      id: 't1',
      name: 'Centennial',
      parkId: 'p1',
      parkName: 'Mont-Tremblant',
      lengthKm: 5.2,
      elevationGainM: 180,
    },
  ])
  expect(send).toHaveBeenCalledTimes(2)
  const cmd = send.mock.calls[0][0]
  expect(cmd).toBeInstanceOf(QueryCommand)
  expect(cmd.input).toEqual({
    TableName: 't',
    KeyConditionExpression: 'pk = :pk',
    ExpressionAttributeValues: { ':pk': 'TRAIL' },
    ExclusiveStartKey: undefined,
  })
  expect(send.mock.calls[1][0].input.ExpressionAttributeValues).toEqual({ ':pk': 'PARK' })
})

test('listTrails paginates across LastEvaluatedKey pages', async () => {
  const cursor = { pk: 'TRAIL', sk: 'ID#t1' }
  const { send, client } = mockClient(
    {
      Items: [{ id: 't1', name: 'Trail 1', parkId: 'p1', lengthKm: 3, elevationGainM: 100 }],
      LastEvaluatedKey: cursor,
    },
    { Items: [{ id: 't2', name: 'Trail 2', parkId: 'p1', lengthKm: 4, elevationGainM: 200 }] },
    { Items: [{ id: 'p1', name: 'Oka' }] },
  )
  const trails = await listTrails({ client, tableName: 't' })
  expect(trails.map((t) => t.id)).toEqual(['t1', 't2'])
  expect(send).toHaveBeenCalledTimes(3)
  expect(send.mock.calls[1][0].input.ExclusiveStartKey).toEqual(cursor)
})

test('listTrails returns empty array without querying parks when no trails exist', async () => {
  const { send, client } = mockClient({}, {})
  expect(await listTrails({ client, tableName: 't' })).toEqual([])
  expect(send).toHaveBeenCalledTimes(1)
})

test('listTrails falls back to empty parkName when park is missing', async () => {
  const { client } = mockClient(
    { Items: [{ id: 't1', name: 'Trail 1', parkId: 'missing', lengthKm: 2, elevationGainM: 0 }] },
    { Items: [] },
  )
  const trails = await listTrails({ client, tableName: 't' })
  expect(trails[0]?.parkName).toBe('')
})

test('listTrails normalizes missing elevationGainM to null', async () => {
  const { client } = mockClient(
    { Items: [{ id: 't1', name: 'Flat', parkId: 'p1', lengthKm: 2 }] },
    { Items: [{ id: 'p1', name: 'Oka' }] },
  )
  const trails = await listTrails({ client, tableName: 't' })
  expect(trails[0]?.elevationGainM).toBeNull()
})

test('getTrail fetches trail by pk and ID#id sk and resolves parkName', async () => {
  const { send, client } = mockClient(
    {
      Item: {
        pk: 'TRAIL',
        sk: 'ID#t1',
        id: 't1',
        name: 'Centennial',
        parkId: 'p1',
        lengthKm: 5.2,
        elevationGainM: 180,
      },
    },
    { Item: { pk: 'PARK', sk: 'ID#p1', id: 'p1', name: 'Mont-Tremblant' } },
  )
  expect(await getTrail('t1', { client, tableName: 't' })).toEqual({
    id: 't1',
    name: 'Centennial',
    parkId: 'p1',
    parkName: 'Mont-Tremblant',
    lengthKm: 5.2,
    elevationGainM: 180,
  })
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[0][0].input).toEqual({
    TableName: 't',
    Key: { pk: 'TRAIL', sk: 'ID#t1' },
  })
  expect(send.mock.calls[1][0]).toBeInstanceOf(GetCommand)
  expect(send.mock.calls[1][0].input).toEqual({
    TableName: 't',
    Key: { pk: 'PARK', sk: 'ID#p1' },
  })
})

test('getTrail returns null without fetching park when item is missing', async () => {
  const { send, client } = mockClient({}, {})
  expect(await getTrail('missing', { client, tableName: 't' })).toBeNull()
  expect(send).toHaveBeenCalledTimes(1)
})

test('getTrail falls back to empty parkName when park is missing', async () => {
  const { client } = mockClient(
    { Item: { id: 't1', name: 'Lonely', parkId: 'missing', lengthKm: 4 } },
    {},
  )
  expect(await getTrail('t1', { client, tableName: 't' })).toEqual({
    id: 't1',
    name: 'Lonely',
    parkId: 'missing',
    parkName: '',
    lengthKm: 4,
    elevationGainM: null,
  })
})







