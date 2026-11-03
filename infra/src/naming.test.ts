import { describe, expect, it } from 'vitest'
import { stackName } from './naming.ts'

describe('stackName', () => {
  it('joins env and app', () => {
    expect(stackName({ env: 'dev', app: 'hikers' })).toBe('dev-hikers')
  })
})
