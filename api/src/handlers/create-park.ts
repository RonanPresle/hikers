import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { createPark } from '../db/parks.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'
import type { ParkInput } from '../validation/park.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type CreateParkDeps = { createPark: typeof createPark }

export const createHandler =
  (deps: CreateParkDeps = { createPark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    if (!event.body) return errorResponse(400, 'Invalid JSON body')
    const body = JSON.parse(event.body) as ParkInput
    return jsonResponse(201, await deps.createPark(body))
  }

export const handler = createHandler()
