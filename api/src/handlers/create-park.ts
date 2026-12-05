import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { forbiddenResponse } from '../auth/groups.ts'
import { createPark } from '../db/parks.ts'
import { jsonResponse } from '../http/responses.ts'
import type { ParkInput } from '../validation/park.ts'

export type CreateParkDeps = { createPark: typeof createPark }

export const createHandler =
  (deps: CreateParkDeps = { createPark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    if (!event.requestContext?.authorizer?.jwt?.claims?.['cognito:groups']) return forbiddenResponse()
    const body = JSON.parse(event.body as string) as ParkInput
    return jsonResponse(201, await deps.createPark(body))
  }

export const handler = createHandler()
