import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { updatePark } from '../db/parks.ts'
import { jsonResponse } from '../http/responses.ts'

export type UpdateParkDeps = { updatePark: typeof updatePark }

export const createHandler =
  (deps: UpdateParkDeps = { updatePark }) =>
  async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    const id = event.pathParameters!.id!
    const body = JSON.parse(event.body!)
    return jsonResponse(200, await deps.updatePark(id, body))
  }

export const handler = createHandler()
