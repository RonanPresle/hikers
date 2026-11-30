export type AuthConfig = {
  userPoolId: string
  clientId: string
  domain: string
  region: string
}

export async function fetchAuthConfig(
  fetcher: typeof fetch = fetch,
): Promise<AuthConfig> {
  const response = await fetcher('/auth-config.json')
  if (!response.ok) {
    throw new Error(`Failed to fetch /auth-config.json: HTTP ${response.status}`)
  }
  return (await response.json()) as AuthConfig
}
