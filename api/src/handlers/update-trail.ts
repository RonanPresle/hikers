import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { ParkNotFoundError, TrailConflictError, TrailNotFoundError } from '../db/client.ts'
import { updateTrail } from '../db/trails.ts'
import { errorResponse, jsonResponse } from '../http/responses.ts'
import { formatZodIssues, trailInputSchema } from '../validation/trail.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type UpdateTrailDeps = { updateTrail: typeof updateTrail }

export const createHandler =
  (deps: UpdateTrailDeps = { updateTrail }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'Trail not found')
    if (!event.body) return errorResponse(400, 'Invalid JSON body')
    const rawBody = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return errorResponse(400, 'Invalid JSON body')
    }
    const parsed = trailInputSchema.safeParse(body)
    if (!parsed.success) return errorResponse(400, 'Invalid trail', formatZodIssues(parsed.error))
    try {
      return jsonResponse(200, await deps.updateTrail(id, parsed.data))
    } catch (error) {
      if (error instanceof TrailNotFoundError) return errorResponse(404, 'Trail not found')
      if (error instanceof ParkNotFoundError) {
        return errorResponse(400, 'Park not found', [{ path: 'parkId', message: 'Park does not exist' }])
      }
      if (error instanceof TrailConflictError) {
        return errorResponse(409, 'A trail with this name already exists in this park')
      }
      console.error('Failed to update trail', error)
      return errorResponse(500, 'Internal server error')
    }
  }

export const handler = createHandler()
