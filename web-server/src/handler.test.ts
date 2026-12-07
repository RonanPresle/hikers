import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it } from 'vitest'
import { createHandler } from './handler.ts'

const webRoot = fileURLToPath(new URL('./__fixtures__/web', import.meta.url))
const handler = createHandler(webRoot)
const indexHtml = readFileSync(`${webRoot}/index.html`, 'utf8')

const authEnv: NodeJS.ProcessEnv = {
  COGNITO_USER_POOL_ID: 'ca-central-1_abc123',
  COGNITO_CLIENT_ID: 'client-123',
  COGNITO_DOMAIN: 'auth.example.com',
  COGNITO_REGION: 'ca-central-1',
}

const authSecurityHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
}

const request = (rawPath: string, method = 'GET', env?: NodeJS.ProcessEnv) =>
  (env ? createHandler(webRoot, env) : handler)({
    rawPath,
    requestContext: { http: { method } },
  } as APIGatewayProxyEventV2)

describe('handler', () => {
  it('returns index.html for /', async () => {
    const response = await request('/')
    expect(response.body).toBe(indexHtml)
  })

  it('returns an html content type for /', async () => {
    const response = await request('/')
    expect(response.headers?.['content-type']).toBe('text/html; charset=utf-8')
  })
  it('sets x-content-type-options to nosniff', async () => {
    const response = await request('/')
    expect(response.headers?.['x-content-type-options']).toBe('nosniff')
  })
  it('sets x-content-type-options to nosniff on 404', async () => {
    const response = await request('/assets/x.js')
    expect(response.headers?.['x-content-type-options']).toBe('nosniff')
  })
  it('returns a js asset as text with a js content type', async () => {
    const response = await request('/assets/app.js')
    expect(response).toMatchObject({
      statusCode: 200,
      headers: { 'content-type': 'text/javascript; charset=utf-8' },
      body: readFileSync(`${webRoot}/assets/app.js`, 'utf8'),
      isBase64Encoded: false,
    })
  })
  it('returns index.html for a path without extension', async () => {
    const response = await request('/trails')
    expect(response.body).toBe(indexHtml)
  })
  it('returns index.html when only a parent segment has a dot', async () => {
    const response = await request('/a.b/c')
    expect(response.body).toBe(indexHtml)
  })
  it('returns a png asset base64 encoded', async () => {
    const response = await request('/assets/logo.png')
    expect(response).toMatchObject({
      statusCode: 200,
      headers: { 'content-type': 'image/png' },
      body: readFileSync(`${webRoot}/assets/logo.png`).toString('base64'),
      isBase64Encoded: true,
    })
  })
  it('returns 404 for a missing file with an extension', async () => {
    const response = await request('/assets/x.js')
    expect(response).toMatchObject({
      statusCode: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: 'Not Found',
    })
  })
  it('returns 404 for a directory', async () => {
    const response = await request('/assets.d')
    expect(response.statusCode).toBe(404)
  })
  it.skipIf(process.getuid?.() === 0)('rethrows read errors other than not found', async () => {
    const root = mkdtempSync(join(tmpdir(), 'web-server-'))
    try {
      writeFileSync(join(root, 'locked.js'), '')
      chmodSync(join(root, 'locked.js'), 0o000)
      const locked = createHandler(root)({
        rawPath: '/locked.js',
        requestContext: { http: { method: 'GET' } },
      } as APIGatewayProxyEventV2)
      await expect(locked).rejects.toMatchObject({ code: 'EACCES' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('returns 404 for a path escaping the web root', async () => {
    const response = await request('/../secret.txt')
    expect(response.statusCode).toBe(404)
  })
  it('returns 404 for an encoded path escaping the web root', async () => {
    const response = await request('/%2e%2e/secret.txt')
    expect(response.statusCode).toBe(404)
  })
  it('decodes the request path', async () => {
    const response = await request('/assets/%61pp.js')
    expect(response.statusCode).toBe(200)
  })
  it('returns 404 for an invalid path encoding', async () => {
    const response = await request('/%E0%A4%A')
    expect(response.statusCode).toBe(404)
  })
  it('returns 405 with an allow header for other methods', async () => {
    const response = await request('/', 'POST')
    expect(response).toMatchObject({ statusCode: 405, headers: { allow: 'GET, HEAD' } })
  })
  it('returns an empty body for HEAD', async () => {
    const response = await request('/', 'HEAD')
    expect(response).toMatchObject({
      statusCode: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      body: '',
    })
  })
  it('sets an immutable cache-control for an asset', async () => {
    const response = await request('/assets/app.js')
    expect(response.headers?.['cache-control']).toBe('public, max-age=31536000, immutable')
  })
  it('sets no-cache cache-control for /', async () => {
    const response = await request('/')
    expect(response.headers?.['cache-control']).toBe('no-cache')
  })
  it('sets no-cache cache-control for the spa fallback', async () => {
    const response = await request('/trails')
    expect(response.headers?.['cache-control']).toBe('no-cache')
  })
  it('sets no-cache cache-control on 404', async () => {
    const response = await request('/assets/x.js')
    expect(response.headers?.['cache-control']).toBe('no-cache')
  })
  it('sets no-cache cache-control on 405', async () => {
    const response = await request('/', 'POST')
    expect(response.headers?.['cache-control']).toBe('no-cache')
  })
  it('returns auth config JSON for GET /auth-config.json', async () => {
    const response = await request('/auth-config.json', 'GET', authEnv)
    expect(response).toMatchObject({
      statusCode: 200,
      body: JSON.stringify({
        userPoolId: 'ca-central-1_abc123',
        clientId: 'client-123',
        domain: 'auth.example.com',
        region: 'ca-central-1',
      }),
      isBase64Encoded: false,
    })
  })
  it('sets json, no-cache, and security headers on /auth-config.json', async () => {
    const response = await request('/auth-config.json', 'GET', authEnv)
    expect(response.headers).toEqual({
      'content-type': 'application/json',
      'cache-control': 'no-cache',
      ...authSecurityHeaders,
    })
  })
  it.each([
    [
      'COGNITO_USER_POOL_ID',
      "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    ],
    [
      'COGNITO_CLIENT_ID',
      "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    ],
    [
      'COGNITO_DOMAIN',
      "default-src 'self'; script-src 'self'; connect-src 'self' https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    ],
    [
      'COGNITO_REGION',
      "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    ],
  ] as const)('returns 500 JSON error when %s is missing', async (key, expectedCsp) => {
    const env = { ...authEnv }
    delete env[key]
    const response = await request('/auth-config.json', 'GET', env)
    expect(response).toEqual({
      statusCode: 500,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
        'content-security-policy': expectedCsp,
      },
      body: JSON.stringify({ error: 'Auth configuration is incomplete' }),
      isBase64Encoded: false,
    })
  })
  it('returns 500 when an auth config env var is blank', async () => {
    const response = await request('/auth-config.json', 'GET', {
      ...authEnv,
      COGNITO_DOMAIN: '   ',
    })
    expect(response.statusCode).toBe(500)
  })
  it('trims surrounding whitespace from auth config values', async () => {
    const response = await request('/auth-config.json', 'GET', {
      COGNITO_USER_POOL_ID: ' ca-central-1_abc123 ',
      COGNITO_CLIENT_ID: '\tclient-123\n',
      COGNITO_DOMAIN: ' auth.example.com ',
      COGNITO_REGION: ' ca-central-1 ',
    })
    expect(JSON.parse(response.body ?? '')).toEqual({
      userPoolId: 'ca-central-1_abc123',
      clientId: 'client-123',
      domain: 'auth.example.com',
      region: 'ca-central-1',
    })
  })
  it('returns an empty body with headers for HEAD /auth-config.json', async () => {
    const response = await request('/auth-config.json', 'HEAD', authEnv)
    expect(response).toEqual({
      statusCode: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-cache',
        ...authSecurityHeaders,
      },
      body: '',
      isBase64Encoded: false,
    })
  })
  it('sets x-frame-options to DENY on HTML responses', async () => {
    const response = await request('/')
    expect(response.headers?.['x-frame-options']).toBe('DENY')
  })
  it('sets referrer-policy to no-referrer on HTML responses', async () => {
    const response = await request('/')
    expect(response.headers?.['referrer-policy']).toBe('no-referrer')
  })
  it('sets baseline content-security-policy when Cognito env vars are absent', async () => {
    const response = await request('/', 'GET', {})
    expect(response.headers?.['content-security-policy']).toBe(
      "default-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
  })
  it('includes COGNITO_DOMAIN in connect-src', async () => {
    const response = await request('/', 'GET', { COGNITO_DOMAIN: 'auth.example.com' })
    expect(response.headers?.['content-security-policy']).toBe(
      "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
  })
  it('does not double-prefix COGNITO_DOMAIN starting with https://', async () => {
    const response = await request('/', 'GET', { COGNITO_DOMAIN: 'https://auth.example.com' })
    expect(response.headers?.['content-security-policy']).toBe(
      "default-src 'self'; script-src 'self'; connect-src 'self' https://auth.example.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
  })
  it('includes COGNITO_REGION endpoint in connect-src', async () => {
    const response = await request('/', 'GET', { COGNITO_REGION: 'ca-central-1' })
    expect(response.headers?.['content-security-policy']).toBe(
      "default-src 'self'; script-src 'self'; connect-src 'self' https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
  })
  it('trims whitespace and omits blank Cognito env vars from connect-src', async () => {
    const response = await request('/', 'GET', {
      COGNITO_DOMAIN: '   ',
      COGNITO_REGION: ' ca-central-1 ',
    })
    expect(response.headers?.['content-security-policy']).toBe(
      "default-src 'self'; script-src 'self'; connect-src 'self' https://cognito-idp.ca-central-1.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
  })
  it('sets security headers on static assets', async () => {
    const response = await request('/assets/app.js', 'GET', authEnv)
    expect(response.headers).toMatchObject(authSecurityHeaders)
  })
  it('sets security headers on 404 responses', async () => {
    const response = await request('/assets/x.js', 'GET', authEnv)
    expect(response.headers).toMatchObject(authSecurityHeaders)
  })
  it('sets security headers on 405 responses', async () => {
    const response = await request('/', 'POST', authEnv)
    expect(response.headers).toMatchObject(authSecurityHeaders)
  })
})
