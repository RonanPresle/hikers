import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { getTrail } from '../db/trails.ts'
import { jsonResponse } from '../http/responses.ts'

export type GetTrailDeps = { getTrail: typeof getTrail }

export const createHandler =
  (deps: GetTrailDeps = { getTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (getGroups(event).length === 0) {
      return forbiddenResponse()
    }
    return jsonResponse(200, await deps.getTrail(event.pathParameters?.id ?? ''))
  }

export const handler = createHandler()
