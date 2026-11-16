import { describe, expect, it } from 'vitest'
import { REQUIRE_BANNER, webCommandHooks } from './web-bundling.ts'

describe('webCommandHooks', () => {
  it('copies the web assets into the web folder of the bundle', () => {
    const hooks = webCommandHooks('/repo/web/dist')
    expect(hooks.afterBundling('/in', '/out')).toEqual([
      'mkdir -p "/out/web"',
      'cp -R "/repo/web/dist/." "/out/web"',
    ])
  })
})

describe('REQUIRE_BANNER', () => {
  it('defines require for CommonJS dependencies in the ESM bundle', () => {
    expect(REQUIRE_BANNER).toBe(
      "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    )
  })
})
