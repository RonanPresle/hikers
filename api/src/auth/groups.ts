import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda'

export const HIKERS_VIEWER_GROUP = 'hikers-viewer'
export const HIKERS_EDITOR_GROUP = 'hikers-editor'

export const getGroups = (event: APIGatewayProxyEventV2WithJWTAuthorizer): string[] => {
  const raw: unknown = event?.requestContext?.authorizer?.jwt?.claims?.['cognito:groups']
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) {
      return []
    }
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      return trimmed.slice(1, -1).split(/[\s,]+/).filter(Boolean)
    }
    return [trimmed]
  }
  return []
}

/** The caller's Cognito account id (the access token's `sub`), or null when the token carries none. */
export const getSub = (event: APIGatewayProxyEventV2WithJWTAuthorizer): string | null => {
  const raw: unknown = event?.requestContext?.authorizer?.jwt?.claims?.sub
  return typeof raw === 'string' && raw.trim() ? raw : null
}

export const hasAnyGroup = (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
  allowedGroups: readonly string[],
): boolean => getGroups(event).some((group) => allowedGroups.includes(group))

export const forbiddenResponse = (): APIGatewayProxyStructuredResultV2 => ({
  statusCode: 403,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ error: 'forbidden' }),
})
