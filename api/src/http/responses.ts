import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda'

/** What went wrong, as a stable code: the web words it (see docs/adr/0002-api-errors-are-codes.md). */
export type ErrorCode =
  | 'invalid_json' | 'invalid_park' | 'invalid_trail' | 'park_not_found' | 'trail_not_found'
  | 'park_name_taken' | 'trail_name_taken' | 'park_has_trails' | 'invalid_hiker' | 'hiker_name_taken'
  | 'forbidden' | 'internal_error'

/** A refused field: its path, a code, and the bound the code needs to be worded. */
export type ValidationIssue = { path: string } & (
  | { code: 'too_short'; min: number }
  | { code: 'too_long'; max: number }
  | { code: 'too_small'; min: number; inclusive: boolean }
  | { code: 'too_big'; max: number; inclusive: boolean }
  | { code: 'invalid_type' | 'invalid_format' | 'unknown_field' | 'invalid' | 'park_not_found' }
)

export const jsonResponse = (
  statusCode: number,
  body: unknown,
): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

export const errorResponse = (
  statusCode: number,
  error: ErrorCode,
  issues?: readonly ValidationIssue[],
): APIGatewayProxyStructuredResultV2 =>
  jsonResponse(
    statusCode,
    issues && issues.length > 0 ? { error, issues } : { error },
  )

// The API's only console owner: logs an unexpected error for CloudWatch, then hides it behind a 500.
export const internalError = (context: string, error: unknown): APIGatewayProxyStructuredResultV2 => {
  console.error(context, error)
  return errorResponse(500, 'internal_error')
}
