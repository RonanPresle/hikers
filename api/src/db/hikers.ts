import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import { z } from 'zod'
import type { Hiker } from '../types/hiker.ts'
import { HIKER_PK, resolveRepo, type RepoOptions } from './client.ts'

// A stored Hiker item is untrusted until parsed.
const hikerItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  occasional: z.boolean(),
  accountSub: z.string().nullish(),
  hikeCount: z.number(),
})
type HikerItem = z.infer<typeof hikerItemSchema>

const toHiker = (item: HikerItem, callerSub: string | null): Hiker => ({
  id: item.id,
  name: item.name,
  occasional: item.occasional,
  hikeCount: item.hikeCount,
  linked: item.accountSub != null,
  mine: callerSub !== null && item.accountSub === callerSub,
})

// The app is French only: names sort in Québec French, the web's LOCALE (web/src/locale.ts), which keeps
// this order as Hikers change.
const LOCALE = 'fr-CA'

// The design's order: regular Hikers before occasional ones; in each group the caller's own Hiker,
// then the most Hikes, then the name in French order.
const byListOrder = (a: Hiker, b: Hiker): number =>
  Number(a.occasional) - Number(b.occasional) ||
  Number(b.mine) - Number(a.mine) ||
  b.hikeCount - a.hikeCount ||
  a.name.localeCompare(b.name, LOCALE)

/** Every Hiker in list order, as seen by the account `callerSub` (null when the caller has none). */
export const listHikers = async (callerSub: string | null, options?: RepoOptions): Promise<Hiker[]> => {
  const { client, tableName } = resolveRepo(options)
  const hikers: Hiker[] = []
  let exclusiveStartKey: Record<string, unknown> | undefined
  do {
    const res = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': HIKER_PK },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    )
    for (const item of res.Items ?? []) hikers.push(toHiker(hikerItemSchema.parse(item), callerSub))
    exclusiveStartKey = res.LastEvaluatedKey
  } while (exclusiveStartKey)
  return hikers.sort(byListOrder)
}
