import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { trails } from '../data/trails.ts'

export const handler = async (): Promise<APIGatewayProxyStructuredResultV2> => {
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(trails),
  }
}
