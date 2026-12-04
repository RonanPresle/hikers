import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { listParks } from '../db/parks.ts'
import { jsonResponse } from '../http/responses.ts'

export type GetParksDeps = {
  listParks: typeof listParks
}

export const createHandler =
  (deps: GetParksDeps = { listParks }) =>
  async (
    _event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => jsonResponse(200, await deps.listParks())

export const handler = createHandler()
