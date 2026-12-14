import type { APIGatewayProxyEventV2 } from 'aws-lambda'

/** The request's JSON body, still unvalidated, or null when it is missing or not JSON (an `invalid_json`). */
export const readJsonBody = (event: Pick<APIGatewayProxyEventV2, 'body' | 'isBase64Encoded'>): { body: unknown } | null => {
  if (!event.body) return null
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
  try {
    return { body: JSON.parse(raw) }
  } catch {
    return null
  }
}
