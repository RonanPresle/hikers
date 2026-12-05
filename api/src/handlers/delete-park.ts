import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse } from '../auth/groups.ts'
import { deletePark } from '../db/parks.ts'

export type DeleteParkDeps = { deletePark: typeof deletePark }

export const createHandler =
  (deps: DeleteParkDeps = { deletePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!event.requestContext?.authorizer?.jwt?.claims?.['cognito:groups']) return forbiddenResponse()
    const id = event.pathParameters!.id!
    await deps.deletePark(id)
    return { statusCode: 204 }
  }

export const handler = createHandler()
