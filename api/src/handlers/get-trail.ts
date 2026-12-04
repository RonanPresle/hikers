import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { getTrail } from '../db/trails.ts'
import { jsonResponse } from '../http/responses.ts'

export type GetTrailDeps = { getTrail: typeof getTrail }

export const createHandler =
  (deps: GetTrailDeps = { getTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, [HIKERS_VIEWER_GROUP])) {
      return forbiddenResponse()
    }
    return jsonResponse(200, await deps.getTrail(event.pathParameters?.id ?? ''))
  }

export const handler = createHandler()
