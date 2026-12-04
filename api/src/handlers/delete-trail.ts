import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { deleteTrail } from '../db/trails.ts'

export type DeleteTrailDeps = { deleteTrail: typeof deleteTrail }

export const createHandler =
  (deps: DeleteTrailDeps = { deleteTrail }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (getGroups(event).length === 0) return forbiddenResponse()
    await deps.deleteTrail(event.pathParameters?.id ?? '')
    return { statusCode: 204 }
  }

export const handler = createHandler()
