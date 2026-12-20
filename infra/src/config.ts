import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSON5 from 'json5'
import { deepMerge } from './deep-merge.ts'
import { parseTier } from './tier.ts'
import { hikersConfigSchema, type HikersConfig } from './types/config.ts'

function readJson5(path: string): Record<string, unknown> {
  return JSON5.parse(readFileSync(path, 'utf8'))
}

export function loadConfig(env: string | undefined, configDir: string): HikersConfig {
  if (!env) {
    throw new Error('Missing environment: pass it with -c env=<env>')
  }
  const tier = parseTier(env)
  const shared = readJson5(join(configDir, 'config.json5'))
  // One file per sandbox and per preview tier, one per CD environment.
  const envFile = join(configDir, `config.${tier === 'cd' ? env : tier}.json5`)
  if (!existsSync(envFile)) {
    throw new Error(`Unknown environment "${env}": ${envFile} not found`)
  }
  const overrides = readJson5(envFile)
  const merged = deepMerge(shared, overrides)
  const result = hikersConfigSchema.safeParse({ ...merged, env })
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `"${issue.path.join('.')}": ${issue.message}`)
    throw new Error(`Invalid config field ${issues.join('; ')} for environment "${env}"`)
  }
  return result.data
}
