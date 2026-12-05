import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { ParkHasTrailsError, ParkNotFoundError } from '../db/client.ts'
import { deletePark } from '../db/parks.ts'
import { errorResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type DeleteParkDeps = { deletePark: typeof deletePark }

export const createHandler =
  (deps: DeleteParkDeps = { deletePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'Park not found')
    try {
      await deps.deletePark(id)
      return { statusCode: 204 }
    } catch (error) {
      if (error instanceof ParkNotFoundError) return errorResponse(404, 'Park not found')
      if (error instanceof ParkHasTrailsError) {
        return errorResponse(409, 'Cannot delete a park that still has trails')
      }
      console.error('Failed to delete park', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
