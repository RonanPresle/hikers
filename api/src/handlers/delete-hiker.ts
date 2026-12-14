import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerChangedError, HikerLinkChangedError, HikerNotFoundError, HikerOnHikesError } from '../db/client.ts'
import { deleteHiker } from '../db/hikers.ts'
import { errorResponse, inUseResponse, internalError } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type DeleteHikerDeps = { deleteHiker: typeof deleteHiker }

export const createHandler =
  (deps: DeleteHikerDeps = { deleteHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'hiker_not_found')
    try {
      await deps.deleteHiker(id)
      return { statusCode: 204 }
    } catch (error) {
      if (error instanceof HikerNotFoundError) return errorResponse(404, 'hiker_not_found')
      if (error instanceof HikerChangedError) return errorResponse(409, 'hiker_changed')
      if (error instanceof HikerLinkChangedError) return errorResponse(409, 'hiker_link_changed')
      if (error instanceof HikerOnHikesError) return inUseResponse('hiker_on_hikes', error.hikeCount)
      return internalError('Failed to delete hiker', error)
    }
  }

export const handler = createHandler()
