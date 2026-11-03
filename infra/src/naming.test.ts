import { describe, expect, it } from 'vitest'
import { resourceName, stackName } from './naming.ts'

describe('stackName', () => {
  it('joins env and app', () => {
    expect(stackName({ env: 'dev', app: 'hikers' })).toBe('dev-hikers')
  })
})

describe('resourceName', () => {
  it('joins env, app and purpose', () => {
    expect(resourceName({ env: 'dev', app: 'hikers' }, 'photos')).toBe('dev-hikers-photos')
  })
})
