import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { Trail } from '../types/trail.ts'
import { idSk, resolveRepo, TRAIL_PK, type RepoOptions } from './client.ts'
import { getPark, listParks } from './parks.ts'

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
  elevationGainM: item.elevationGainM ?? null,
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
  return items.map((item) => toTrail(item, parkNames.get(item.parkId) ?? ''))
}

export const getTrail = async (id: string, options?: RepoOptions): Promise<Trail | null> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(
    new GetCommand({ TableName: tableName, Key: { pk: TRAIL_PK, sk: idSk(id) } }),
  )
  if (!res.Item) return null
  const item = res.Item as TrailItem
  const park = await getPark(item.parkId, options)
  return toTrail(item, park?.name as string)
}

