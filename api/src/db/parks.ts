import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { Park } from '../types/park.ts'
import { idSk, PARK_PK, resolveRepo, type RepoOptions } from './client.ts'

type ParkItem = { id: string; name: string }
const toPark = (item: ParkItem): Park => ({ id: item.id, name: item.name })

export const listParks = async (options?: RepoOptions): Promise<Park[]> => {
  const { client, tableName } = resolveRepo(options)
  const parks: Park[] = []
  let exclusiveStartKey: Record<string, unknown> | undefined
  do {
    const res = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': PARK_PK },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    )
    for (const item of (res.Items ?? []) as ParkItem[]) parks.push(toPark(item))
    exclusiveStartKey = res.LastEvaluatedKey
  } while (exclusiveStartKey)
  return parks
}

export const getPark = async (id: string, options?: RepoOptions): Promise<Park | null> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: PARK_PK, sk: idSk(id) } }),
  )
  return res.Item ? toPark(res.Item as ParkItem) : null
}
