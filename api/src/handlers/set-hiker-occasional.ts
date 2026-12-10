import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getSub, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerNotFoundError } from '../db/client.ts'
import { setHikerOccasional } from '../db/hikers.ts'
import { readJsonBody } from '../http/request.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'
import { hikerOccasionalSchema } from '../validation/hiker.ts'
import { validationIssues } from '../validation/issues.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type SetHikerOccasionalDeps = { setHikerOccasional: typeof setHikerOccasional }

/** `PUT /api/hikers/{id}/occasional` with `{ occasional }`: marks a Hiker occasional, or regular again. */
export const createHandler =
  (deps: SetHikerOccasionalDeps = { setHikerOccasional }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'hiker_not_found')
    const json = readJsonBody(event)
    if (!json) return errorResponse(400, 'invalid_json')
    const parsed = hikerOccasionalSchema.safeParse(json.body)
    if (!parsed.success) return errorResponse(400, 'invalid_hiker', validationIssues(parsed.error))
    try {
      return jsonResponse(200, await deps.setHikerOccasional(id, parsed.data.occasional, getSub(event)))
    } catch (error) {
      if (error instanceof HikerNotFoundError) return errorResponse(404, 'hiker_not_found')
      return internalError('Failed to set whether a hiker is occasional', error)
    }
  }

export const handler = createHandler()
