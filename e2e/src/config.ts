const BASE_URL_ERROR =
  'BASE_URL must be set to a valid http(s) URL (e.g. BASE_URL=https://... pnpm test or in e2e/.env.local)'

export const loadLocalEnv = (fileUrl: URL): void => {
  try {
    process.loadEnvFile(fileUrl)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return
    }
    throw error
  }
}

export const resolveBaseUrl = (env: NodeJS.ProcessEnv): string => {
  const value = env.BASE_URL?.trim()
  if (!value) throw new Error(BASE_URL_ERROR)

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error(BASE_URL_ERROR)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(BASE_URL_ERROR)
  }

  return value
}

const E2E_EMAIL_ERROR =
  'E2E_USER_EMAIL must be set (e.g. in environment or e2e/.env.local)'
const E2E_PASSWORD_ERROR =
  'E2E_USER_PASSWORD must be set (e.g. in environment or e2e/.env.local)'

export type E2eCredentials = {
  email: string
  password: string
}

export const resolveE2eCredentials = (env: NodeJS.ProcessEnv): E2eCredentials => {
  const email = env.E2E_USER_EMAIL?.trim()
  if (!email) throw new Error(E2E_EMAIL_ERROR)

  const password = env.E2E_USER_PASSWORD
  if (!password) throw new Error(E2E_PASSWORD_ERROR)

  return { email, password }
}
