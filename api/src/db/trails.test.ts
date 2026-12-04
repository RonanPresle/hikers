import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import type { DynamoClient } from './client.ts'
import { listTrails } from './trails.ts'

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
