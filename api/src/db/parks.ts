import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { Park } from '../types/park.ts'
import { PARK_PK, resolveRepo, type RepoOptions } from './client.ts'

type ParkItem = { id: string; name: string }
const toPark = (item: ParkItem): Park => ({ id: item.id, name: item.name })

export const listParks = async (options?: RepoOptions): Promise<Park[]> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': PARK_PK },
      ExclusiveStartKey: undefined,
    }),
  )
  return ((res.Items ?? []) as ParkItem[]).map(toPark)
}
