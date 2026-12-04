import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { createTrail } from '../db/trails.ts'
import { jsonResponse } from '../http/responses.ts'

export type CreateTrailDeps = { createTrail: typeof createTrail }

export const createHandler =
  (deps: CreateTrailDeps = { createTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (getGroups(event).length === 0) {
      return forbiddenResponse()
    }
    return jsonResponse(201, await deps.createTrail(JSON.parse(event.body ?? '{}')))
  }

export const handler = createHandler()
