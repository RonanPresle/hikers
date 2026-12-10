import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getSub, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerAlreadyClaimedError, HikerLinkChangedError, HikerNotFoundError } from '../db/client.ts'
import { claimHiker } from '../db/hikers.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type ClaimHikerDeps = { claimHiker: typeof claimHiker }

/** `POST /api/hikers/{id}/claim`: the caller says this Hiker is them, which moves their link from any other Hiker. */
export const createHandler =
  (deps: ClaimHikerDeps = { claimHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    const sub = getSub(event)
    if (!hasAnyGroup(event, ALLOWED_GROUPS) || sub === null) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'hiker_not_found')
    try {
      return jsonResponse(200, await deps.claimHiker(id, sub))
    } catch (error) {
      if (error instanceof HikerNotFoundError) return errorResponse(404, 'hiker_not_found')
      if (error instanceof HikerAlreadyClaimedError) return errorResponse(409, 'hiker_already_claimed')
      if (error instanceof HikerLinkChangedError) return errorResponse(409, 'hiker_link_changed')
      return internalError('Failed to claim a hiker', error)
    }
  }

export const handler = createHandler()
