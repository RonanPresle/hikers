import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  configure: vi.fn(),
  setKeyValueStorage: vi.fn(),
  cookieStorage: vi.fn(),
}))

vi.mock('aws-amplify', () => ({ Amplify: { configure: mocks.configure } }))
vi.mock('aws-amplify/auth/enable-oauth-listener', () => ({}))
vi.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: mocks.setKeyValueStorage },
}))
vi.mock('aws-amplify/utils', () => ({
  CookieStorage: class {
    constructor(options: unknown) {
      mocks.cookieStorage(options)
    }
  },
}))

import { CookieStorage } from 'aws-amplify/utils'
import { configureAuth, fetchAuthConfig, initAuth } from './config.ts'

beforeEach(() => vi.clearAllMocks())

const validPayload = {
  userPoolId: 'ca-central-1_abc123',
  clientId: 'client-id-123',
  domain: 'hikers.auth.ca-central-1.amazoncognito.com',
  region: 'ca-central-1',
}
const httpsLocation = { origin: 'https://hikers.example', protocol: 'https:' }

function mockFetcher(body: unknown, ok = true, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue({ ok, status, json: async () => body } as Response)
}

test('fetchAuthConfig fetches /auth-config.json and returns config', async () => {
  const fetcher = mockFetcher(validPayload)
  const config = await fetchAuthConfig(fetcher)
  expect(fetcher).toHaveBeenCalledWith('/auth-config.json')
  expect(config).toEqual(validPayload)
})

test('fetchAuthConfig throws on non-OK HTTP response', async () => {
  const fetcher = mockFetcher({}, false, 500)
  await expect(fetchAuthConfig(fetcher)).rejects.toThrow(/500/)
})

test.each([
  ['null payload', null],
  ['missing userPoolId', { ...validPayload, userPoolId: undefined }],
  ['blank clientId', { ...validPayload, clientId: '   ' }],
  ['blank domain', { ...validPayload, domain: '' }],
  ['non-string region', { ...validPayload, region: 123 }],
])('fetchAuthConfig throws on %s', async (_label, payload) => {
  const fetcher = mockFetcher(payload)
  await expect(fetchAuthConfig(fetcher)).rejects.toThrow(/Invalid auth config/)
})

test('fetchAuthConfig strips leading https:// and trailing slashes from domain', async () => {
  const fetcher = mockFetcher({
    ...validPayload,
    domain: '  https://hikers.auth.ca-central-1.amazoncognito.com/  ',
  })
  expect((await fetchAuthConfig(fetcher)).domain).toBe(validPayload.domain)
})

test('configureAuth uses host-only secure CookieStorage on https', () => {
  configureAuth(validPayload, httpsLocation)
  expect(mocks.cookieStorage).toHaveBeenCalledWith({
    path: '/', expires: 7, sameSite: 'strict', secure: true,
  })
  expect(mocks.setKeyValueStorage).toHaveBeenCalledWith(expect.any(CookieStorage))
})

test('configureAuth disables CookieStorage secure flag on http', () => {
  configureAuth(validPayload, { origin: 'http://localhost:5173', protocol: 'http:' })
  expect(mocks.cookieStorage).toHaveBeenCalledWith(expect.objectContaining({ secure: false }))
})

test('configureAuth sets token storage before calling Amplify.configure', () => {
  configureAuth(validPayload, httpsLocation)
  expect(mocks.configure).toHaveBeenCalledTimes(1)
  expect(mocks.setKeyValueStorage.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.configure.mock.invocationCallOrder[0],
  )
})

test('configureAuth configures Amplify with Cognito OAuth PKCE settings', () => {
  configureAuth(validPayload, httpsLocation)
  expect(mocks.configure).toHaveBeenCalledWith({
    Auth: {
      Cognito: {
        userPoolId: validPayload.userPoolId,
        userPoolClientId: validPayload.clientId,
        loginWith: {
          oauth: {
            domain: validPayload.domain,
            scopes: ['openid', 'email'],
            redirectSignIn: [httpsLocation.origin],
            redirectSignOut: [httpsLocation.origin],
            responseType: 'code',
          },
        },
      },
    },
  })
})

test('initAuth fetches config, configures Amplify, and returns config', async () => {
  const fetcher = mockFetcher(validPayload)
  const config = await initAuth(fetcher, httpsLocation)
  expect(config).toEqual(validPayload)
  expect(mocks.setKeyValueStorage).toHaveBeenCalledTimes(1)
  expect(mocks.configure).toHaveBeenCalledTimes(1)
})
