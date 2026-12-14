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

const transactionCanceledSchema = z.object({
  name: z.literal('TransactionCanceledException'),
  CancellationReasons: z.array(z.object({ Code: z.string().optional() })).optional(),
})

// The per-item reasons of a cancelled transaction, or null when err is another failure.
export const cancellationReasons = (err: unknown): Array<{ Code?: string }> | null => {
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
