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
  return (await response.json()) as AuthConfig
}
