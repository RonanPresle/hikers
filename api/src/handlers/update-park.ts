import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { ParkConflictError, ParkNotFoundError } from '../db/client.ts'
import { updatePark } from '../db/parks.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'
import { parkInputSchema } from '../validation/park.ts'
import { validationIssues } from '../validation/issues.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type UpdateParkDeps = { updatePark: typeof updatePark }

export const createHandler =
  (deps: UpdateParkDeps = { updatePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'park_not_found')
    if (!event.body) return errorResponse(400, 'invalid_json')
    const rawBody = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return errorResponse(400, 'invalid_json')
    }
    const parsed = parkInputSchema.safeParse(body)
    if (!parsed.success) return errorResponse(400, 'invalid_park', validationIssues(parsed.error))
    try {
      return jsonResponse(200, await deps.updatePark(id, parsed.data))
    } catch (error) {
      if (error instanceof ParkNotFoundError) return errorResponse(404, 'park_not_found')
      if (error instanceof ParkConflictError) {
        return errorResponse(409, 'park_name_taken')
      }
      return internalError('Failed to update park', error)
    }
  }

export const handler = createHandler()
