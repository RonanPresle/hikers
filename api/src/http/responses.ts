import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda'

export type ValidationIssue = {
  path: string
  message: string
}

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
  message: string,
  issues?: readonly ValidationIssue[],
): APIGatewayProxyStructuredResultV2 =>
  jsonResponse(
    statusCode,
    issues && issues.length > 0 ? { error: message, issues } : { error: message },
  )

// The API's only console owner: logs an unexpected error for CloudWatch, then hides it behind a 500.
export const internalError = (context: string, error: unknown): APIGatewayProxyStructuredResultV2 => {
  console.error(context, error)
  return errorResponse(500, 'Internal server error')
}
