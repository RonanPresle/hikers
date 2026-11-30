import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { trails } from '../data/trails.ts'

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyStructuredResultV2> => {
  if (getGroups(event).length === 0) {
    return forbiddenResponse()
  }
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(trails),
  }
}
