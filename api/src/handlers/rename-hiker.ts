import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getSub, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerChangedError, HikerConflictError, HikerNotFoundError } from '../db/client.ts'
import { renameHiker } from '../db/hikers.ts'
import { readJsonBody } from '../http/request.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'
import { hikerInputSchema } from '../validation/hiker.ts'
import { validationIssues } from '../validation/issues.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type RenameHikerDeps = { renameHiker: typeof renameHiker }

/** `PUT /api/hikers/{id}` with `{ name }`. Only the name: whether a Hiker is occasional has its own endpoint. */
export const createHandler =
  (deps: RenameHikerDeps = { renameHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const id = event.pathParameters?.id?.trim()
    if (!id) return errorResponse(404, 'hiker_not_found')
    const json = readJsonBody(event)
    if (!json) return errorResponse(400, 'invalid_json')
    const parsed = hikerInputSchema.safeParse(json.body)
    if (!parsed.success) return errorResponse(400, 'invalid_hiker', validationIssues(parsed.error))
    try {
      return jsonResponse(200, await deps.renameHiker(id, parsed.data, getSub(event)))
    } catch (error) {
      if (error instanceof HikerNotFoundError) return errorResponse(404, 'hiker_not_found')
      if (error instanceof HikerConflictError) return errorResponse(409, 'hiker_name_taken')
      if (error instanceof HikerChangedError) return errorResponse(409, 'hiker_changed')
      return internalError('Failed to rename hiker', error)
    }
  }

export const handler = createHandler()
