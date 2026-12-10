import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getSub, hasAnyGroup, HIKERS_EDITOR_GROUP, HIKERS_VIEWER_GROUP } from '../auth/groups.ts'
import { getMyHiker } from '../db/hikers.ts'
import { internalError, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] as const

export type GetMyHikerDeps = { getMyHiker: typeof getMyHiker }

/** `GET /api/me/hiker`: the caller's own Hiker, or `null` when they have none (a 200, so a Viewer reads it too). */
export const createHandler =
  (deps: GetMyHikerDeps = { getMyHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const sub = getSub(event)
    if (sub === null) return jsonResponse(200, null)
    try {
      return jsonResponse(200, await deps.getMyHiker(sub))
    } catch (error) {
      return internalError('Failed to get the caller\'s hiker', error)
    }
  }

export const handler = createHandler()
