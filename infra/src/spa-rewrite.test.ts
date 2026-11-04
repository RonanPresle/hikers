import { describe, expect, it } from 'vitest'
import { spaRewriteFunctionCode } from './spa-rewrite.ts'

type Request = { uri: string }
const handler = new Function(`${spaRewriteFunctionCode}; return handler`)() as (event: {
  request: Request
}) => Request

function rewriteUri(uri: string): string {
  return handler({ request: { uri } }).uri
}

describe('spa rewrite function', () => {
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
