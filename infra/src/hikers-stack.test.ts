import { App } from 'aws-cdk-lib'
import { describe, expect, it } from 'vitest'
import type { HikersConfig } from './config.ts'
import { HikersStack } from './hikers-stack.ts'

const config: HikersConfig = {
  env: 'dev',
  app: 'hikers',
  account: '111111111111',
  region: 'ca-central-1',
}

function createStack(): HikersStack {
  return new HikersStack(new App(), 'Test', { config })
}

function synthesizedTags(): Record<string, string> {
  const stack = createStack()
  const artifact = (stack.node.root as App).synth().getStackByName(stack.stackName)
  return artifact.tags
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
    expect(synthesizedTags().env).toBe('dev')
  })

  it('tags the stack with the app', () => {
    expect(synthesizedTags().app).toBe('hikers')
  })
})
