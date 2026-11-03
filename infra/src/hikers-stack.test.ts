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

describe('HikersStack', () => {
  it('is named <env>-<app>', () => {
    expect(createStack().stackName).toBe('dev-hikers')
  })
})
