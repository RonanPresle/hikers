import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'
import {
  forbiddenResponse,
  hasAnyGroup,
  HIKERS_EDITOR_GROUP,
  HIKERS_VIEWER_GROUP,
} from '../auth/groups.ts'
import { trails } from '../data/trails.ts'

const ALLOWED_GROUPS = [HIKERS_VIEWER_GROUP, HIKERS_EDITOR_GROUP] as const

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyStructuredResultV2> => {
  if (!hasAnyGroup(event, ALLOWED_GROUPS)) {
    return forbiddenResponse()
  }
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(trails),
  }
}
