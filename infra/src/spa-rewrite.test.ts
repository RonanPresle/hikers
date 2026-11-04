import { describe, expect, it } from 'vitest'
import { rewriteUri } from './spa-rewrite.ts'

describe('rewriteUri', () => {
  it('rewrites a route without extension to /index.html', () => {
    expect(rewriteUri('/hikes/42')).toBe('/index.html')
  })
})
