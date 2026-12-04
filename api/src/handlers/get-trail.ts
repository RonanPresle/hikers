import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import {
  forbiddenResponse,
  hasAnyGroup,
  HIKERS_EDITOR_GROUP,
  HIKERS_VIEWER_GROUP,
} from '../auth/groups.ts'
import { getTrail } from '../db/trails.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] as const

export type GetTrailDeps = { getTrail: typeof getTrail }

export const createHandler =
  (deps: GetTrailDeps = { getTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) {
      return forbiddenResponse()
    }
    const id = event.pathParameters?.id?.trim()
    if (!id) {
      return errorResponse(404, 'Trail not found')
    }
    try {
      const trail = await deps.getTrail(id)
      return trail ? jsonResponse(200, trail) : errorResponse(404, 'Trail not found')
    } catch (error) {
      console.error('Failed to get trail', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
