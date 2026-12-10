import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { z } from 'zod'

export const PARK_PK = 'PARK'
export const TRAIL_PK = 'TRAIL'
export const HIKER_PK = 'HIKER'
export const UNIQUE_PARK_PK = 'UNIQUE#PARK'
export const UNIQUE_TRAIL_PK = 'UNIQUE#TRAIL'
export const UNIQUE_HIKER_PK = 'UNIQUE#HIKER'
export const idSk = (id: string): string => `ID#${id}`
/** The account lock: at most one Hiker per account, at `ACCOUNT#<sub>` / `HIKER`, holding its `hikerId`. */
export const accountLockKey = (sub: string) => ({ pk: `ACCOUNT#${sub}`, sk: 'HIKER' })
export const normalizeName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export const uniqueParkSk = (name: string): string => normalizeName(name)
export const uniqueHikerSk = (name: string): string => normalizeName(name)
export const uniqueTrailSk = (parkId: string, name: string): string =>
  `${parkId}#${normalizeName(name)}`

export class TrailNotFoundError extends Error {
  override readonly name = 'TrailNotFoundError'
}
export class ParkNotFoundError extends Error {
  override readonly name = 'ParkNotFoundError'
}
export class TrailConflictError extends Error {
  override readonly name = 'TrailConflictError'
}
export class ParkConflictError extends Error {
  override readonly name = 'ParkConflictError'
}
export class ParkHasTrailsError extends Error {
  override readonly name = 'ParkHasTrailsError'
}
export class HikerConflictError extends Error {
  override readonly name = 'HikerConflictError'
}
export class HikerNotFoundError extends Error {
  override readonly name = 'HikerNotFoundError'
}
/** Another write changed the Hiker, or its name lock, after it was read: the write was refused. */
export class HikerChangedError extends Error {
  override readonly name = 'HikerChangedError'
}
/** The Hiker is already linked to another account. */
export class HikerAlreadyClaimedError extends Error {
  override readonly name = 'HikerAlreadyClaimedError'
}
/** A concurrent write changed a Hiker's link, or the account's, after it was read: the write was refused. */
export class HikerLinkChangedError extends Error {
  override readonly name = 'HikerLinkChangedError'
}
/** A Hiker on Hikes can't be removed (docs/adr/0001-reference-counters-guard-deletes.md). */
export class HikerOnHikesError extends Error {
  override readonly name = 'HikerOnHikesError'
  readonly hikeCount: number
  constructor(hikeCount: number) {
    super(`Hiker is on ${hikeCount} Hikes`)
    this.hikeCount = hikeCount
  }
}

const transactionCanceledSchema = z.object({
  name: z.literal('TransactionCanceledException'),
  CancellationReasons: z.array(z.object({ Code: z.string().optional(), Item: z.record(z.string(), z.unknown()).optional() })).optional(),
})
export type CancellationReason = { Code?: string; Item?: Record<string, unknown> }

// The per-item reasons of a cancelled transaction, or null when err is another failure. `Item` is the
// item a failed condition saw when asked (ReturnValuesOnConditionCheckFailure), in DynamoDB's wire format.
export const cancellationReasons = (err: unknown): CancellationReason[] | null => {
  if (!(err instanceof Error)) return null
  const parsed = transactionCanceledSchema.safeParse(err)
  return parsed.success ? (parsed.data.CancellationReasons ?? []) : null
}

export type DynamoClient = Pick<DynamoDBDocumentClient, 'send'>
export type RepoOptions = { client?: DynamoClient; tableName?: string }

let defaultClient: DynamoDBDocumentClient | undefined

export const getDefaultClient = (): DynamoDBDocumentClient => {
  defaultClient ??= DynamoDBDocumentClient.from(new DynamoDBClient({}))
  return defaultClient
}

export const getTableName = (env: NodeJS.ProcessEnv = process.env): string => {
  const tableName = env.TABLE_NAME?.trim()
  if (!tableName) throw new Error('TABLE_NAME environment variable is required')
  return tableName
}

export const resolveRepo = (options?: RepoOptions): { client: DynamoClient; tableName: string } => ({
  client: options?.client ?? getDefaultClient(),
  tableName: options?.tableName ?? getTableName(),
})
