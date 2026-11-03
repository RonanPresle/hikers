import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSON5 from 'json5'

export interface HikersConfig {
  env: string
  app: string
  account: string
  region: string
}

function readJson5(path: string): Record<string, unknown> {
  return JSON5.parse(readFileSync(path, 'utf8'))
}

export function loadConfig(env: string | undefined, configDir: string): HikersConfig {
  const shared = readJson5(join(configDir, 'config.json5'))
  const overrides = readJson5(join(configDir, `config.${env}.json5`))
  return { ...shared, ...overrides } as unknown as HikersConfig
}
