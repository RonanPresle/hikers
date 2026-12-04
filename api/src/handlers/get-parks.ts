import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { forbiddenResponse, getGroups } from '../auth/groups.ts'
import { listParks } from '../db/parks.ts'
import { jsonResponse } from '../http/responses.ts'

export type GetParksDeps = {
  listParks: typeof listParks
}

export const createHandler =
  (deps: GetParksDeps = { listParks }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> => {
    if (getGroups(event).length === 0) {
      return forbiddenResponse()
    }
    return jsonResponse(200, await deps.listParks())
  }

export const handler = createHandler()
