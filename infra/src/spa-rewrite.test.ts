import { describe, expect, it } from 'vitest'
import { rewriteUri, spaRewriteFunctionCode } from './spa-rewrite.ts'

describe('rewriteUri', () => {
  it('rewrites a route without extension to /index.html', () => {
    expect(rewriteUri('/hikes/42')).toBe('/index.html')
  })

  it('keeps a file uri unchanged', () => {
    expect(rewriteUri('/assets/app.js')).toBe('/assets/app.js')
  })

  it('keeps the root uri unchanged', () => {
    expect(rewriteUri('/')).toBe('/')
  })

  it('rewrites a route under a dotted directory', () => {
    expect(rewriteUri('/a.b/c')).toBe('/index.html')
  })
})

describe('spaRewriteFunctionCode', () => {
  it('defines a handler that rewrites the request uri', () => {
    const handler = new Function(`${spaRewriteFunctionCode}; return handler`)()
    expect(handler({ request: { uri: '/hikes/42' } })).toEqual({ uri: '/index.html' })
  })
})
