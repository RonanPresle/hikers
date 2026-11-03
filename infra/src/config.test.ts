import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
})
