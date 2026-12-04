import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { Trail } from '../types/trail.ts'
import { resolveRepo, TRAIL_PK, type RepoOptions } from './client.ts'
import { listParks } from './parks.ts'

type TrailItem = {
  id: string
  name: string
  parkId: string
  lengthKm: number
  elevationGainM?: number | null
}

const toTrail = (item: TrailItem, parkName: string): Trail => ({
  id: item.id,
  name: item.name,
  parkId: item.parkId,
  parkName,
  lengthKm: item.lengthKm,
  elevationGainM: item.elevationGainM as number | null,
})

export const listTrails = async (options?: RepoOptions): Promise<Trail[]> => {
  const { client, tableName } = resolveRepo(options)
  const items: TrailItem[] = []
  let exclusiveStartKey: Record<string, unknown> | undefined
  do {
    const res = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': TRAIL_PK },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    )
    for (const item of (res.Items ?? []) as TrailItem[]) items.push(item)
    exclusiveStartKey = res.LastEvaluatedKey
  } while (exclusiveStartKey)
  if (items.length === 0) return []
  const parks = await listParks(options)
  const parkNames = new Map(parks.map((p) => [p.id, p.name]))
  return items.map((item) => toTrail(item, parkNames.get(item.parkId) as string))
}
