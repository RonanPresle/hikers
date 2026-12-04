import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { updateTrail } from '../db/trails.ts'
import { jsonResponse } from '../http/responses.ts'

export type UpdateTrailDeps = { updateTrail: typeof updateTrail }

export const createHandler =
  (deps: UpdateTrailDeps = { updateTrail }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (getGroups(event).length === 0) return forbiddenResponse()
    return jsonResponse(200, await deps.updateTrail(event.pathParameters?.id ?? '', JSON.parse(event.body ?? '{}')))
  }

export const handler = createHandler()
