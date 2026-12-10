import { randomUUID } from 'node:crypto'
import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb'
import { z } from 'zod'
import type { Hiker } from '../types/hiker.ts'
import type { HikerInput } from '../validation/hiker.ts'
import {
  accountLockKey, cancellationReasons, HIKER_PK, HikerAlreadyClaimedError, HikerChangedError, HikerConflictError, HikerLinkChangedError, HikerNotFoundError, HikerOnHikesError, idSk, resolveRepo, UNIQUE_HIKER_PK, uniqueHikerSk, type CancellationReason, type RepoOptions,
} from './client.ts'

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

/** Adds a regular Hiker with no Hikes and no account, unless another Hiker has the same cleaned-up name. */
export const createHiker = async (input: HikerInput, options?: RepoOptions): Promise<Hiker> => {
  const { client, tableName } = resolveRepo(options)
  const id = randomUUID()
  const now = new Date().toISOString()
  const hiker = { id, name: input.name, occasional: false, hikeCount: 0 }
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: { pk: HIKER_PK, sk: idSk(id), entityType: 'HIKER', ...hiker, createdAt: now, updatedAt: now },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: { pk: UNIQUE_HIKER_PK, sk: uniqueHikerSk(input.name), entityType: 'UNIQUE_HIKER', hikerId: id },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
        ],
      }),
    )
  } catch (err) {
    if (cancellationReasons(err)?.[1]?.Code === 'ConditionalCheckFailed') {
      throw new HikerConflictError(`Hiker ${input.name} already exists`)
    }
    throw err
  }
  return toHiker(hiker, null)
}

// The stored Hiker `id`, read before a conditioned write.
const readHiker = async (id: string, { client, tableName }: Required<RepoOptions>): Promise<HikerItem> => {
  const res = await client.send(new GetCommand({ TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) } }))
  if (!res.Item) throw new HikerNotFoundError(`Hiker ${id} not found`)
  return hikerItemSchema.parse(res.Item)
}

// A write cancelled by a failed condition or a concurrent transaction: something changed since it was read.
const changedMeanwhile = (reasons: CancellationReason[]): boolean =>
  reasons.some((r) => r.Code === 'ConditionalCheckFailed' || r.Code === 'TransactionConflict')

// The name lock must still be this Hiker's: a lock that is gone or moved means another write got there first.
const hikerLockGuard = (id: string) => ({ ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': id } })

// Why a rename write was cancelled. [0] is the Hiker; then the old lock, and the new one when the lock moves.
const renameRefusal = (err: unknown, id: string, name: string, lockMoves: boolean): unknown => {
  const reasons = cancellationReasons(err)
  if (reasons === null) return err
  if (reasons[0]?.Code === 'ConditionalCheckFailed' && !reasons[0].Item) return new HikerNotFoundError(`Hiker ${id} not found`)
  if (lockMoves && reasons[2]?.Code === 'ConditionalCheckFailed') return new HikerConflictError(`Hiker ${name} already exists`)
  return changedMeanwhile(reasons) ? new HikerChangedError(`Hiker ${id} changed`) : err
}

/**
 * Renames a Hiker, as seen by the account `callerSub`. The name lock moves in the same write, unless the
 * cleaned-up name is unchanged (only case or accents differ): then the write just checks the lock is still theirs.
 * The write is refused if another one renamed the Hiker since it was read.
 */
export const renameHiker = async (id: string, input: HikerInput, callerSub: string | null, options?: RepoOptions): Promise<Hiker> => {
  const { client, tableName } = resolveRepo(options)
  const existing = await readHiker(id, { client, tableName })
  const oldLockSk = uniqueHikerSk(existing.name)
  const newLockSk = uniqueHikerSk(input.name)
  const lockMoves = oldLockSk !== newLockSk
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) }, ConditionExpression: 'attribute_exists(pk) AND #name = :oldName',
              UpdateExpression: 'SET #name = :name, updatedAt = :updatedAt', ExpressionAttributeNames: { '#name': 'name' },
              ExpressionAttributeValues: { ':name': input.name, ':oldName': existing.name, ':updatedAt': new Date().toISOString() },
              ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
            },
          },
          ...(lockMoves ? [
            { Delete: { TableName: tableName, Key: { pk: UNIQUE_HIKER_PK, sk: oldLockSk }, ...hikerLockGuard(id) } },
            { Put: { TableName: tableName, Item: { pk: UNIQUE_HIKER_PK, sk: newLockSk, entityType: 'UNIQUE_HIKER', hikerId: id }, ConditionExpression: 'attribute_not_exists(pk)' } },
          ] : [
            { ConditionCheck: { TableName: tableName, Key: { pk: UNIQUE_HIKER_PK, sk: oldLockSk }, ...hikerLockGuard(id) } },
          ]),
        ],
      }),
    )
  } catch (err) {
    throw renameRefusal(err, id, input.name, lockMoves)
  }
  return toHiker({ ...existing, name: input.name }, callerSub)
}

/** Marks a Hiker occasional, or regular again, as seen by the account `callerSub`. */
export const setHikerOccasional = async (id: string, occasional: boolean, callerSub: string | null, options?: RepoOptions): Promise<Hiker> => {
  const { client, tableName } = resolveRepo(options)
  try {
    const res = await client.send(
      new UpdateCommand({
        TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) }, ConditionExpression: 'attribute_exists(pk)',
        UpdateExpression: 'SET occasional = :occasional, updatedAt = :updatedAt',
        ExpressionAttributeValues: { ':occasional': occasional, ':updatedAt': new Date().toISOString() },
        ReturnValues: 'ALL_NEW',
      }),
    )
    return toHiker(hikerItemSchema.parse(res.Attributes), callerSub)
  } catch (err) {
    if (err instanceof Error && err.name === 'ConditionalCheckFailedException') throw new HikerNotFoundError(`Hiker ${id} not found`)
    throw err
  }
}

// The count a failed delete condition saw, from the item in DynamoDB's wire format; null when the Hiker was gone.
const wireHikeCountSchema = z.object({ hikeCount: z.object({ N: z.coerce.number() }) })
const hikeCountSeen = (item: Record<string, unknown> | undefined): number | null => {
  const parsed = wireHikeCountSchema.safeParse(item)
  return parsed.success ? parsed.data.hikeCount.N : null
}

// Why a delete write was cancelled. [0] is the Hiker; its name lock follows, then its account lock when claimed.
const deleteRefusal = (err: unknown, id: string): unknown => {
  const reasons = cancellationReasons(err)
  if (reasons === null) return err
  const hiker = reasons[0]
  if (hiker?.Code === 'ConditionalCheckFailed') {
    const hikeCount = hikeCountSeen(hiker.Item)
    if (hikeCount === null) return new HikerNotFoundError(`Hiker ${id} not found`)
    return hikeCount > 0 ? new HikerOnHikesError(hikeCount) : new HikerLinkChangedError(`The link of Hiker ${id} changed`)
  }
  if (reasons[2]?.Code === 'ConditionalCheckFailed') return new HikerLinkChangedError(`The account of Hiker ${id} changed`)
  return changedMeanwhile(reasons) ? new HikerChangedError(`Hiker ${id} changed`) : err
}

/**
 * Removes a Hiker with its name lock, and its account lock when claimed, unless the Hiker is on a Hike: one write
 * conditioned on hikeCount = 0 (ADR 0001) and on the link being as read.
 */
export const deleteHiker = async (id: string, options?: RepoOptions): Promise<void> => {
  const { client, tableName } = resolveRepo(options)
  const existing = await readHiker(id, { client, tableName })
  if (existing.hikeCount > 0) throw new HikerOnHikesError(existing.hikeCount)
  const sub = existing.accountSub
  const lockGuard = { ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': id } }
  try {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Delete: {
              TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) },
              ...(sub == null
                ? { ConditionExpression: 'attribute_exists(pk) AND hikeCount = :zero AND attribute_not_exists(accountSub)', ExpressionAttributeValues: { ':zero': 0 } }
                : { ConditionExpression: 'attribute_exists(pk) AND hikeCount = :zero AND accountSub = :sub', ExpressionAttributeValues: { ':zero': 0, ':sub': sub } }),
              ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
            },
          },
          { Delete: { TableName: tableName, Key: { pk: UNIQUE_HIKER_PK, sk: uniqueHikerSk(existing.name) }, ...lockGuard } },
          ...(sub == null ? [] : [{ Delete: { TableName: tableName, Key: accountLockKey(sub), ...lockGuard } }]),
        ],
      }),
    )
  } catch (err) {
    throw deleteRefusal(err, id)
  }
}

const accountLockSchema = z.object({ hikerId: z.string() })

// The account a failed target condition saw, from the item in DynamoDB's wire format: null when unlinked.
const wireAccountSchema = z.object({ accountSub: z.object({ S: z.string() }).optional() })
const accountSeen = (item: Record<string, unknown>): string | null => wireAccountSchema.parse(item).accountSub?.S ?? null

// A link write cancelled by another write changed the link of the Hiker, or of the account, since it was read.
const linkChangedOr = (reasons: CancellationReason[], id: string, err: unknown): unknown =>
  changedMeanwhile(reasons) ? new HikerLinkChangedError(`The link of Hiker ${id} or of its account changed`) : err

// Why a claim write was cancelled. [0] is the target Hiker; the account lock and the old Hiker follow.
const claimRefusal = (err: unknown, id: string, sub: string): unknown => {
  const reasons = cancellationReasons(err)
  if (reasons === null) return err
  const target = reasons[0]
  if (target?.Code === 'ConditionalCheckFailed') {
    if (!target.Item) return new HikerNotFoundError(`Hiker ${id} not found`)
    const seen = accountSeen(target.Item)
    if (seen !== null && seen !== sub) return new HikerAlreadyClaimedError(`Hiker ${id} is already claimed`)
  }
  return linkChangedOr(reasons, id, err)
}

/**
 * Links the Hiker `id` to the account `sub`, which says the Hiker is them. An account has at most one Hiker
 * and a Hiker at most one account: claiming another Hiker moves the link, in one write whose conditions
 * refuse it if either link changed since it was read.
 */
export const claimHiker = async (id: string, sub: string, options?: RepoOptions): Promise<Hiker> => {
  const { client, tableName } = resolveRepo(options)
  const target = await readHiker(id, { client, tableName })
  if (target.accountSub === sub) return toHiker(target, sub)
  if (target.accountSub != null) throw new HikerAlreadyClaimedError(`Hiker ${id} is already claimed`)
  const lockKey = accountLockKey(sub)
  const lock = await client.send(new GetCommand({ TableName: tableName, Key: lockKey }))
  const oldId = lock.Item ? accountLockSchema.parse(lock.Item).hikerId : null
  const now = new Date().toISOString()
  // A first claim takes the account lock; a move points it at the new Hiker and frees the old one.
  const accountItems = oldId === null
    ? [{ Put: { TableName: tableName, Item: { ...lockKey, entityType: 'ACCOUNT_HIKER', hikerId: id }, ConditionExpression: 'attribute_not_exists(pk)' } }]
    : [
      {
        Update: {
          TableName: tableName, Key: lockKey, ConditionExpression: 'hikerId = :oldId',
          UpdateExpression: 'SET hikerId = :id', ExpressionAttributeValues: { ':id': id, ':oldId': oldId },
        },
      },
      {
        Update: {
          TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(oldId) }, ConditionExpression: 'accountSub = :sub',
          UpdateExpression: 'REMOVE accountSub SET updatedAt = :now', ExpressionAttributeValues: { ':sub': sub, ':now': now },
        },
      },
    ]
  try {
    await client.send(new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) },
            ConditionExpression: 'attribute_exists(pk) AND attribute_not_exists(accountSub)',
            UpdateExpression: 'SET accountSub = :sub, updatedAt = :now',
            ExpressionAttributeValues: { ':sub': sub, ':now': now },
            ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
          },
        },
        ...accountItems,
      ],
    }))
  } catch (err) {
    throw claimRefusal(err, id, sub)
  }
  return toHiker({ ...target, accountSub: sub }, sub)
}

// An unlink write cancelled because another unlink got there first: the Hiker, [0], was seen linked to no one.
const unlinkedMeanwhile = (err: unknown): boolean => {
  const target = cancellationReasons(err)?.[0]
  return target?.Code === 'ConditionalCheckFailed' && target.Item !== undefined && accountSeen(target.Item) === null
}

// Why an unlink write was cancelled. [0] is the Hiker, [1] the account lock.
const unlinkRefusal = (err: unknown, id: string): unknown => {
  const reasons = cancellationReasons(err)
  if (reasons === null) return err
  if (reasons[0]?.Code === 'ConditionalCheckFailed' && !reasons[0].Item) return new HikerNotFoundError(`Hiker ${id} not found`)
  const changed = reasons.some((r) => r.Code === 'ConditionalCheckFailed' || r.Code === 'TransactionConflict')
  return changed ? new HikerLinkChangedError(`The link of Hiker ${id} or of its account changed`) : err
}

/**
 * Unlinks the Hiker `id` from its account, whichever Editor asks: the Hiker loses `accountSub` and the account
 * its lock in one write, refused if the link changed since it was read.
 */
export const unlinkHiker = async (id: string, options?: RepoOptions): Promise<Hiker> => {
  const { client, tableName } = resolveRepo(options)
  const res = await client.send(new GetCommand({ TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) } }))
  if (!res.Item) throw new HikerNotFoundError(`Hiker ${id} not found`)
  const target = hikerItemSchema.parse(res.Item)
  const sub = target.accountSub
  if (sub == null) return toHiker(target, null)
  try {
    await client.send(new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(id) }, ConditionExpression: 'accountSub = :sub',
            UpdateExpression: 'REMOVE accountSub SET updatedAt = :now',
            ExpressionAttributeValues: { ':sub': sub, ':now': new Date().toISOString() },
            ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
          },
        },
        { Delete: { TableName: tableName, Key: accountLockKey(sub), ConditionExpression: 'hikerId = :id', ExpressionAttributeValues: { ':id': id } } },
      ],
    }))
  } catch (err) {
    if (!unlinkedMeanwhile(err)) throw unlinkRefusal(err, id)
  }
  return toHiker({ ...target, accountSub: null }, null)
}

/** The account's own Hiker, or null when it has none. */
export const getMyHiker = async (sub: string, options?: RepoOptions): Promise<Hiker | null> => {
  const { client, tableName } = resolveRepo(options)
  const lock = await client.send(new GetCommand({ TableName: tableName, Key: accountLockKey(sub) }))
  if (!lock.Item) return null
  const { hikerId } = accountLockSchema.parse(lock.Item)
  const res = await client.send(new GetCommand({ TableName: tableName, Key: { pk: HIKER_PK, sk: idSk(hikerId) } }))
  return res.Item ? toHiker(hikerItemSchema.parse(res.Item), sub) : null
}
