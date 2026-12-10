import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { HikerConflictError } from '../db/client.ts'
import { createHiker } from '../db/hikers.ts'
import { readJsonBody } from '../http/request.ts'
import { errorResponse, internalError, jsonResponse } from '../http/responses.ts'
import { hikerInputSchema } from '../validation/hiker.ts'
import { validationIssues } from '../validation/issues.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type CreateHikerDeps = { createHiker: typeof createHiker }

export const createHandler =
  (deps: CreateHikerDeps = { createHiker }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    const json = readJsonBody(event)
    if (!json) return errorResponse(400, 'invalid_json')
    const parsed = hikerInputSchema.safeParse(json.body)
    if (!parsed.success) return errorResponse(400, 'invalid_hiker', validationIssues(parsed.error))
    try {
      return jsonResponse(201, await deps.createHiker(parsed.data))
    } catch (error) {
      if (error instanceof HikerConflictError) return errorResponse(409, 'hiker_name_taken')
      return internalError('Failed to create hiker', error)
    }
  }

export const handler = createHandler()
