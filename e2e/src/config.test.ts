import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveE2eCredentials } from './config.ts'

describe('resolveE2eCredentials', () => {
  it('returns email and preserves leading/trailing spaces in password', () => {
    const credentials = resolveE2eCredentials({
      E2E_USER_EMAIL: 'hiker@example.com',
      E2E_USER_PASSWORD: ' secret pass ',
    })

    assert.deepEqual(credentials, {
      email: 'hiker@example.com',
      password: ' secret pass ',
    })
  })

  it('trims surrounding whitespace from E2E_USER_EMAIL', () => {
    const credentials = resolveE2eCredentials({
      E2E_USER_EMAIL: '  hiker@example.com  ',
      E2E_USER_PASSWORD: 'secret',
    })

    assert.equal(credentials.email, 'hiker@example.com')
  })
})
