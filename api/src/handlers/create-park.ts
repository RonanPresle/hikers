import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { ParkConflictError } from '../db/client.ts'
import { createPark } from '../db/parks.ts'
import { readJsonBody } from '../http/request.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'
import { parkInputSchema } from '../validation/park.ts'
import { validationIssues } from '../validation/issues.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type CreateParkDeps = { createPark: typeof createPark }

export const createHandler =
  (deps: CreateParkDeps = { createPark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const json = readJsonBody(event)
    if (!json) return errorResponse(400, 'invalid_json')
    const parsed = parkInputSchema.safeParse(json.body)
    if (!parsed.success) return errorResponse(400, 'invalid_park', validationIssues(parsed.error))
    try {
      return jsonResponse(201, await deps.createPark(parsed.data))
    } catch (error) {
      if (error instanceof ParkConflictError) {
        return errorResponse(409, 'park_name_taken')
      }
      return internalError('Failed to create park', error)
    }
  }

export const handler = createHandler()
