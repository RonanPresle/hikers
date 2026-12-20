import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

const base = "{ app: 'hikers', account: '111111111111', region: 'ca-central-1' }"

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

  it('adds the env to the config', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': '{}' })
    expect(loadConfig('dev', dir).env).toBe('dev')
  })

  it('throws when the env is missing', () => {
    const dir = configDir({ 'config.json5': base })
    expect(() => loadConfig(undefined, dir)).toThrow('-c env=<env>')
  })

  it('throws when the env is not a tier name', () => {
    const dir = configDir({ 'config.json5': base })
    expect(() => loadConfig('rpe-sandbox', dir)).toThrow('Invalid environment "rpe-sandbox"')
  })

  it('throws when the env has no config file', () => {
    const dir = configDir({ 'config.json5': base })
    expect(() => loadConfig('stage', dir)).toThrow('Unknown environment "stage"')
  })

  it('throws when a required field is missing', () => {
    const dir = configDir({
      'config.json5': "{ app: 'hikers', region: 'ca-central-1' }",
      'config.dev.json5': '{}',
    })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "account"')
  })

  it('throws when the account is not a 12-digit id', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': "{ account: '123' }" })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "account"')
  })

  it('throws when the region is not an aws region code', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': "{ region: 'Canada' }" })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "region"')
  })

  it('throws when the app is not lowercase', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': "{ app: 'Hikers' }" })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "app"')
  })

  it('throws on an unknown config field', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': "{ regoin: 'us-east-1' }" })
    expect(() => loadConfig('dev', dir)).toThrow('regoin')
  })

  it('loads the real dev config', () => {
    const config = loadConfig('dev', fileURLToPath(new URL('../config', import.meta.url)))
    expect(config).toMatchObject({ app: 'hikers', region: 'ca-central-1' })
  })

  it('throws on authEnv, which is gone', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': "{ authEnv: 'dev' }" })
    expect(() => loadConfig('dev', dir)).toThrow('authEnv')
  })

  it('loads one sandbox file for every sandbox', () => {
    const dir = configDir({ 'config.json5': base, 'config.sandbox.json5': "{ region: 'us-east-1' }" })
    expect(loadConfig('sb-rpe', dir)).toMatchObject({ env: 'sb-rpe', region: 'us-east-1' })
    expect(loadConfig('sb-bob', dir)).toMatchObject({ env: 'sb-bob', region: 'us-east-1' })
  })

  it('loads one preview file for every preview', () => {
    const dir = configDir({ 'config.json5': base, 'config.preview.json5': '{}' })
    expect(loadConfig('pr-12', dir).env).toBe('pr-12')
  })

  it('defaults localCallbackUrls to an empty array when omitted', () => {
    const dir = configDir({ 'config.json5': base, 'config.dev.json5': '{}' })
    expect(loadConfig('dev', dir).localCallbackUrls).toEqual([])
  })

  it('throws when a localCallbackUrl is not a valid URL', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['not-a-url'] }",
    })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "localCallbackUrls.0"')
  })

  it('throws when a localCallbackUrl uses an unsafe scheme', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['javascript:alert(1)'] }",
    })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "localCallbackUrls.0"')
  })

  it('accepts an https URL in localCallbackUrls', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['https://example.com/callback'] }",
    })
    expect(loadConfig('dev', dir).localCallbackUrls).toEqual(['https://example.com/callback'])
  })

  it('throws when a localCallbackUrl uses http for a non-loopback host', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['http://example.com'] }",
    })
    expect(() => loadConfig('dev', dir)).toThrow('Invalid config field "localCallbackUrls.0"')
  })

  it('accepts an http localhost URL in localCallbackUrls', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['http://localhost:5173'] }",
    })
    expect(loadConfig('dev', dir).localCallbackUrls).toEqual(['http://localhost:5173'])
  })

  it('accepts an http 127.0.0.1 URL in localCallbackUrls', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['http://127.0.0.1:5173'] }",
    })
    expect(loadConfig('dev', dir).localCallbackUrls).toEqual(['http://127.0.0.1:5173'])
  })

  it('accepts an http [::1] URL in localCallbackUrls', () => {
    const dir = configDir({
      'config.json5': base,
      'config.dev.json5': "{ localCallbackUrls: ['http://[::1]:5173'] }",
    })
    expect(loadConfig('dev', dir).localCallbackUrls).toEqual(['http://[::1]:5173'])
  })

  it('loads localhost callback URL in the real dev config', () => {
    const config = loadConfig('dev', fileURLToPath(new URL('../config', import.meta.url)))
    expect(config.localCallbackUrls).toEqual(['http://localhost:5173'])
  })

  it('loads localhost callback URL in the real sandbox config', () => {
    const config = loadConfig('sb-rpe', fileURLToPath(new URL('../config', import.meta.url)))
    expect(config.localCallbackUrls).toEqual(['http://localhost:5173'])
  })
})
