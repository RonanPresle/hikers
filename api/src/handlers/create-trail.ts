import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import { createTrail } from '../db/trails.ts'
import { jsonResponse } from '../http/responses.ts'

export type CreateTrailDeps = { createTrail: typeof createTrail }

export const createHandler =
  (deps: CreateTrailDeps = { createTrail }) =>
  async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyStructuredResultV2> =>
    jsonResponse(201, await deps.createTrail(JSON.parse(event.body ?? '{}')))

export const handler = createHandler()
