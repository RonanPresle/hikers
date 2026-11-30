import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname, relative, resolve, sep } from 'node:path'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { contentType } from 'mime-types'

const TEXT_TYPES = ['application/json', 'application/javascript', 'image/svg+xml']

const isText = (type: string): boolean => {
  const mediaType = type.split(';')[0]
  return mediaType.startsWith('text/') || TEXT_TYPES.includes(mediaType)
}

const NOSNIFF = { 'x-content-type-options': 'nosniff' }
const NO_CACHE = { 'cache-control': 'no-cache' }
const IMMUTABLE = { 'cache-control': 'public, max-age=31536000, immutable' }
const JSON_HEADERS = { 'content-type': 'application/json', ...NOSNIFF, ...NO_CACHE }

const buildCsp = (env: NodeJS.ProcessEnv): string => {
  const domain = env.COGNITO_DOMAIN?.trim()
  const region = env.COGNITO_REGION?.trim()
  const connectSrc = [
    "'self'",
    ...(domain ? [domain.startsWith('https://') ? domain : `https://${domain}`] : []),
    ...(region ? [`https://cognito-idp.${region}.amazonaws.com`] : []),
  ]
  return [
    "default-src 'self'",
    "script-src 'self'",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ')
}

const securityHeaders = (env: NodeJS.ProcessEnv): Record<string, string> => ({
  ...NOSNIFF,
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': buildCsp(env),
})

const notFound = (env: NodeJS.ProcessEnv): APIGatewayProxyStructuredResultV2 => ({
  statusCode: 404,
  headers: { 'content-type': 'text/plain; charset=utf-8', ...securityHeaders(env), ...NO_CACHE },
  body: 'Not Found',
  isBase64Encoded: false,
})

const NOT_FOUND_CODES = ['ENOENT', 'ENOTDIR', 'EISDIR']

const readFileOrNull = (filePath: string): Promise<Buffer | null> =>
  readFile(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code && NOT_FOUND_CODES.includes(error.code)) return null
    throw error
  })

const methodNotAllowed = (env: NodeJS.ProcessEnv): APIGatewayProxyStructuredResultV2 => ({
  statusCode: 405,
  headers: { allow: 'GET, HEAD', ...securityHeaders(env), ...NO_CACHE },
})

const decodePath = (rawPath: string): string | null => {
  try {
    return decodeURIComponent(rawPath)
  } catch {
    return null
  }
}

const authConfig = (env: NodeJS.ProcessEnv): APIGatewayProxyStructuredResultV2 => {
  const userPoolId = env.COGNITO_USER_POOL_ID?.trim()
  const clientId = env.COGNITO_CLIENT_ID?.trim()
  const domain = env.COGNITO_DOMAIN?.trim()
  const region = env.COGNITO_REGION?.trim()
  if (!userPoolId || !clientId || !domain || !region) {
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Auth configuration is incomplete' }),
      isBase64Encoded: false,
    }
  }
  return {
    statusCode: 200,
    headers: { ...JSON_HEADERS, ...securityHeaders(env) },
    body: JSON.stringify({ userPoolId, clientId, domain, region }),
    isBase64Encoded: false,
  }
}

const serve = async (
  webRoot: string,
  rawPath: string,
  env: NodeJS.ProcessEnv,
): Promise<APIGatewayProxyStructuredResultV2> => {
  const requestPath = decodePath(rawPath)
  if (requestPath === null) return notFound(env)
  if (requestPath === '/auth-config.json') return authConfig(env)
  const relativePath = extname(requestPath) ? requestPath : 'index.html'
  const filePath = resolve(webRoot, `.${sep}${relativePath}`)
  if (!filePath.startsWith(resolve(webRoot) + sep)) return notFound(env)
  const type = contentType(extname(filePath)) || 'application/octet-stream'
  const content = await readFileOrNull(filePath)
  if (!content) return notFound(env)
  const text = isText(type)
  const isAsset = relative(resolve(webRoot), filePath).startsWith(`assets${sep}`)
  return {
    statusCode: 200,
    headers: {
      'content-type': type,
      ...securityHeaders(env),
      ...(isAsset ? IMMUTABLE : NO_CACHE),
    },
    body: content.toString(text ? 'utf8' : 'base64'),
    isBase64Encoded: !text,
  }
}

export const createHandler =
  (webRoot: string, env: NodeJS.ProcessEnv = process.env) =>
  async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    const method = event.requestContext.http.method
    if (method !== 'GET' && method !== 'HEAD') return methodNotAllowed(env)
    const response = await serve(webRoot, event.rawPath, env)
    return method === 'HEAD' ? { ...response, body: '', isBase64Encoded: false } : response
  }

export const handler = createHandler(fileURLToPath(new URL('./web', import.meta.url)))
