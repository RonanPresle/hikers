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
import { listTrails } from '../db/trails.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] as const

export type GetTrailsDeps = { listTrails: typeof listTrails }

export const createHandler =
  (deps: GetTrailsDeps = { listTrails }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) {
      return forbiddenResponse()
    }
    try {
      return jsonResponse(200, await deps.listTrails())
    } catch (error) {
      console.error('Failed to list trails', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
