import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveE2eCredentials } from './config.ts'

void describe('resolveE2eCredentials', () => {
  void it('returns email and preserves leading/trailing spaces in password', () => {
    const credentials = resolveE2eCredentials({
      E2E_USER_EMAIL: 'hiker@example.com',
      E2E_USER_PASSWORD: ' secret pass ',
    })

    assert.deepEqual(credentials, {
      email: 'hiker@example.com',
      password: ' secret pass ',
    })
  })

  void it('trims surrounding whitespace from E2E_USER_EMAIL', () => {
    const credentials = resolveE2eCredentials({
      E2E_USER_EMAIL: '  hiker@example.com  ',
      E2E_USER_PASSWORD: 'secret',
    })

    assert.equal(credentials.email, 'hiker@example.com')
  })

  void it('throws when E2E_USER_EMAIL is missing or blank', () => {
    for (const email of [undefined, '', '   ']) {
      assert.throws(
        () => resolveE2eCredentials({ E2E_USER_EMAIL: email, E2E_USER_PASSWORD: 'secret' }),
        /E2E_USER_EMAIL.*e2e\/\.env\.local/,
      )
    }
  })

  void it('throws when E2E_USER_PASSWORD is missing or empty', () => {
    for (const password of [undefined, '']) {
      assert.throws(
        () => resolveE2eCredentials({ E2E_USER_EMAIL: 'hiker@example.com', E2E_USER_PASSWORD: password }),
        /E2E_USER_PASSWORD.*e2e\/\.env\.local/,
      )
    }
  })
})
