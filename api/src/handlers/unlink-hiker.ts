import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerLinkChangedError, HikerNotFoundError } from '../db/client.ts'
import { unlinkHiker } from '../db/hikers.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type UnlinkHikerDeps = { unlinkHiker: typeof unlinkHiker }

/**
 * `DELETE /api/hikers/{id}/claim`: any Editor unlinks a Hiker from its account. A Hiker linked to no one
 * already is a 200 as well, with the Hiker as it is.
 */
export const createHandler =
  (deps: UnlinkHikerDeps = { unlinkHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'hiker_not_found')
    try {
      return jsonResponse(200, await deps.unlinkHiker(id))
    } catch (error) {
      if (error instanceof HikerNotFoundError) return errorResponse(404, 'hiker_not_found')
      if (error instanceof HikerLinkChangedError) return errorResponse(409, 'hiker_link_changed')
      return internalError('Failed to unlink a hiker', error)
    }
  }

export const handler = createHandler()
