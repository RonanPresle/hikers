import { readFileSync } from 'node:fs'
import { App } from 'aws-cdk-lib'
import { describe, expect, it } from 'vitest'
import type { HikersConfig } from './types/config.ts'
import { HikersStack } from './hikers-stack.ts'

const config: HikersConfig = {
  env: 'dev',
  app: 'hikers',
  account: '111111111111',
  region: 'ca-central-1',
}

// Same feature flags as `cdk synth`, so tests see the real behavior.
const { context } = JSON.parse(readFileSync(new URL('../cdk.json', import.meta.url), 'utf8'))

function createStack(): HikersStack {
  return new HikersStack(new App({ context }), 'Test', { config })
}

function stackTags(): Record<string, string> {
  return createStack().tags.tagValues()
}

describe('HikersStack', () => {
  it('is named <env>-<app>', () => {
    expect(createStack().stackName).toBe('dev-hikers')
  })

  it('uses the account from the config', () => {
    expect(createStack().account).toBe('111111111111')
  })

  it('uses the region from the config', () => {
    expect(createStack().region).toBe('ca-central-1')
  })

  it('tags the stack with the env', () => {
    expect(stackTags().env).toBe('dev')
  })

  it('tags the stack with the app', () => {
    expect(stackTags().app).toBe('hikers')
  })
})
