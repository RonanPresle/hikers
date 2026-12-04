import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { createTrail } from '../db/trails.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type CreateTrailDeps = { createTrail: typeof createTrail }

export const createHandler =
  (deps: CreateTrailDeps = { createTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) {
      return forbiddenResponse()
    }
    if (!event.body) {
      return errorResponse(400, 'Invalid JSON body')
    }
    let body: unknown
    try {
      body = JSON.parse(event.body)
    } catch {
      return errorResponse(400, 'Invalid JSON body')
    }
    return jsonResponse(201, await deps.createTrail(body as Parameters<typeof createTrail>[0]))
  }

export const handler = createHandler()
