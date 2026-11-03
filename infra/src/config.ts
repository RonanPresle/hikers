import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSON5 from 'json5'

export interface HikersConfig {
  env: string
  app: string
  account: string
  region: string
}

const ENVIRONMENTS: readonly string[] = ['dev', 'rpesandbox']

const REQUIRED_FIELDS = ['app', 'account', 'region'] as const

function readJson5(path: string): Record<string, unknown> {
  return JSON5.parse(readFileSync(path, 'utf8'))
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function deepMerge(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(override)) {
    const current = result[key]
    result[key] = isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value
  }
  return result
}

export function loadConfig(env: string | undefined, configDir: string): HikersConfig {
  if (!env) {
    throw new Error('Missing environment: pass it with -c env=<env>')
  }
  if (!ENVIRONMENTS.includes(env)) {
    throw new Error(`Invalid environment "${env}": expected one of ${ENVIRONMENTS.join(', ')}`)
  }
  const shared = readJson5(join(configDir, 'config.json5'))
  const envFile = join(configDir, `config.${env}.json5`)
  if (!existsSync(envFile)) {
    throw new Error(`Unknown environment "${env}": ${envFile} not found`)
  }
  const overrides = readJson5(envFile)
  const merged = deepMerge(shared, overrides)
  for (const field of REQUIRED_FIELDS) {
    const value = merged[field]
    if (typeof value !== 'string' || value === '') {
      throw new Error(`Missing config field "${field}" for environment "${env}"`)
    }
  }
  return { ...merged, env } as unknown as HikersConfig
}
