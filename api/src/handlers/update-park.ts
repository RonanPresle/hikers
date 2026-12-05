import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { ParkConflictError, ParkNotFoundError } from '../db/client.ts'
import { updatePark } from '../db/parks.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'
import { parkInputSchema } from '../validation/park.ts'
import { formatZodIssues } from '../validation/trail.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type UpdateParkDeps = { updatePark: typeof updatePark }

export const createHandler =
  (deps: UpdateParkDeps = { updatePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'Park not found')
    if (!event.body) return errorResponse(400, 'Invalid JSON body')
    const rawBody = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return errorResponse(400, 'Invalid JSON body')
    }
    const parsed = parkInputSchema.safeParse(body)
    if (!parsed.success) return errorResponse(400, 'Invalid park', formatZodIssues(parsed.error))
    try {
      return jsonResponse(200, await deps.updatePark(id, parsed.data))
    } catch (error) {
      if (error instanceof ParkNotFoundError) return errorResponse(404, 'Park not found')
      if (error instanceof ParkConflictError) {
        return errorResponse(409, 'A park with this name already exists')
      }
      console.error('Failed to update park', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
