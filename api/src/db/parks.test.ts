import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import { expect, test, vi } from 'vitest'
import type { DynamoClient } from './client.ts'
import { listParks } from './parks.ts'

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
