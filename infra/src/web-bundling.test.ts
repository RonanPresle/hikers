import { describe, expect, it } from 'vitest'
import { webCommandHooks } from './web-bundling.ts'

describe('webCommandHooks', () => {
  it('copies the web assets into the web folder of the bundle', () => {
    const hooks = webCommandHooks('/repo/web/dist')
    expect(hooks.afterBundling('/in', '/out')).toEqual([
      'mkdir -p "/out/web"',
      'cp -R "/repo/web/dist/." "/out/web"',
    ])
  })
})
