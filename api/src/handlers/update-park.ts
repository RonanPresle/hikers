import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { updatePark } from '../db/parks.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type UpdateParkDeps = { updatePark: typeof updatePark }

export const createHandler =
  (deps: UpdateParkDeps = { updatePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'Park not found')
    if (!event.body) return errorResponse(400, 'Invalid JSON body')
    const body = JSON.parse(event.body)
    return jsonResponse(200, await deps.updatePark(id, body))
  }

export const handler = createHandler()
