import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import {
  forbiddenResponse,
  getSub,
  hasAnyGroup,
  HIKERS_EDITOR_GROUP,
  HIKERS_VIEWER_GROUP,
} from '../auth/groups.ts'
import { listHikers } from '../db/hikers.ts'
import { internalError, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] as const

export type GetHikersDeps = {
  listHikers: typeof listHikers
}

export const createHandler =
  (deps: GetHikersDeps = { listHikers }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) {
      return forbiddenResponse()
    }
    try {
      return jsonResponse(200, await deps.listHikers(getSub(event)))
    } catch (error) {
      return internalError('Failed to list hikers', error)
    }
  }

export const handler = createHandler()
