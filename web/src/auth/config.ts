import 'aws-amplify/auth/enable-oauth-listener'
import { Amplify } from 'aws-amplify'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { CookieStorage } from 'aws-amplify/utils'

export type AuthConfig = {
  userPoolId: string
  clientId: string
  domain: string
  region: string
}

type AuthLocation = Pick<Location, 'origin' | 'protocol'>

function requireString(data: Record<string, unknown>, key: keyof AuthConfig): string {
  const value = data[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Invalid auth config: missing or blank "${key}"`)
  }
  return value.trim()
}

function normalizeDomain(raw: string): string {
  const domain = raw.replace(/^https:\/\//i, '').replace(/\/+$/, '')
  if (domain === '') {
    throw new Error('Invalid auth config: missing or blank "domain"')
  }
  return domain
}

export async function fetchAuthConfig(fetcher: typeof fetch = fetch): Promise<AuthConfig> {
  const response = await fetcher('/auth-config.json')
  if (!response.ok) {
    throw new Error(`Failed to fetch /auth-config.json: HTTP ${response.status}`)
  }
  const data: unknown = await response.json()
  if (typeof data !== 'object' || data === null) {
    throw new Error('Invalid auth config: expected JSON object')
  }
  const record: Record<string, unknown> = Object.fromEntries(Object.entries(data))
  return {
    userPoolId: requireString(record, 'userPoolId'),
    clientId: requireString(record, 'clientId'),
    domain: normalizeDomain(requireString(record, 'domain')),
    region: requireString(record, 'region'),
  }
}

export function configureAuth(config: AuthConfig, location: AuthLocation = window.location): void {
  cognitoUserPoolsTokenProvider.setKeyValueStorage(
    new CookieStorage({
      path: '/',
      expires: 7,
      sameSite: 'strict',
      secure: location.protocol === 'https:',
    }),
  )
  const oauth = {
    domain: config.domain,
    scopes: ['openid', 'email'],
    redirectSignIn: [location.origin],
    redirectSignOut: [location.origin],
    responseType: 'code' as const,
  }
  Amplify.configure({
    Auth: {
      Cognito: { userPoolId: config.userPoolId, userPoolClientId: config.clientId, loginWith: { oauth } },
    },
  })
}

export async function initAuth(
  fetcher: typeof fetch = fetch,
  location: AuthLocation = window.location,
): Promise<AuthConfig> {
  const config = await fetchAuthConfig(fetcher)
  configureAuth(config, location)
  return config
}
