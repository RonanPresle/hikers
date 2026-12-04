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
