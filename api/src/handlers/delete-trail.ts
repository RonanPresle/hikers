import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { TrailNotFoundError } from '../db/client.ts'
import { deleteTrail } from '../db/trails.ts'
import { errorResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type DeleteTrailDeps = { deleteTrail: typeof deleteTrail }

export const createHandler =
  (deps: DeleteTrailDeps = { deleteTrail }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'Trail not found')
    try {
      await deps.deleteTrail(id)
      return { statusCode: 204 }
    } catch (error) {
      if (error instanceof TrailNotFoundError) return errorResponse(404, 'Trail not found')
      console.error('Failed to delete trail', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
