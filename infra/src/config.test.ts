import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

const base = "{ app: 'hikers', account: '111', region: 'ca-central-1' }"

function configDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'hikers-config-'))
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content)
  }
  return dir
}

describe('loadConfig', () => {
  it('lets the env file override the shared file', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ region: 'us-east-1' }",
    })
    expect(loadConfig('dev', dir).region).toBe('us-east-1')
  })

  it('merges nested objects recursively', () => {
    const dir = configDir({
      'config.json5': "{ app: 'hikers', account: '111', region: 'ca-central-1', tags: { a: '1', b: '2' } }",
      'config.dev.json5': "{ tags: { b: '3' } }",
    })
    const config = loadConfig('dev', dir) as unknown as Record<string, unknown>
    expect(config.tags).toEqual({ a: '1', b: '3' })
  })

  it('adds the env to the config', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': '{}' })
    expect(loadConfig('dev', dir).env).toBe('dev')
  })

  it('throws when the env is missing', () => {
    const dir = configDir({ 'config.json5': base })
    expect(() => loadConfig(undefined, dir)).toThrow('-c env=<env>')
  })

  it('throws when the env is not an allowed value', () => {
    const dir = configDir({ 'config.json5': base, 'config.prod.json5': '{}' })
    expect(() => loadConfig('prod', dir)).toThrow('Invalid environment "prod"')
  })

  it('throws when the env has no config file', () => {
    const dir = configDir({ 'config.json5': base })
    expect(() => loadConfig('rpesandbox', dir)).toThrow('Unknown environment "rpesandbox"')
  })

  it('throws when a required field is missing', () => {
    const dir = configDir({
      'config.json5': "{ app: 'hikers', region: 'ca-central-1' }",
      'config.dev.json5': '{}',
    })
    expect(() => loadConfig('dev', dir)).toThrow('Missing config field "account"')
  })

  it('loads the real dev config', () => {
    const config = loadConfig('dev', fileURLToPath(new URL('../config', import.meta.url)))
    expect(config).toMatchObject({ app: 'hikers', region: 'ca-central-1' })
  })
})
