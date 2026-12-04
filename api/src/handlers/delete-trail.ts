import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, hasAnyGroup, HIKERS_EDITOR_GROUP } from '../auth/groups.ts'
import { deleteTrail } from '../db/trails.ts'

const ALLOWED_GROUPS = [HIKERS_EDITOR_GROUP] as const

export type DeleteTrailDeps = { deleteTrail: typeof deleteTrail }

export const createHandler =
  (deps: DeleteTrailDeps = { deleteTrail }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!hasAnyGroup(event, ALLOWED_GROUPS)) return forbiddenResponse()
    await deps.deleteTrail(event.pathParameters?.id ?? '')
    return { statusCode: 204 }
  }

export const handler = createHandler()
