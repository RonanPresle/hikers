import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda'

export const handler = async (): Promise<APIGatewayProxyStructuredResultV2> => {
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
  }
}
