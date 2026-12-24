import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { redact } from './redactingReporter.ts'

const password = 'pa$$ "word"'

void describe('redact', () => {
  void it('removes the password, raw or quoted as in a call log', () => {
    assert.equal(redact(`Fill "${password}"`, password), 'Fill "***"')
    assert.equal(redact(`- fill(${JSON.stringify(password)})`, password), '- fill("***")')
  })

  void it('removes bearer tokens and JWTs, including five-part refresh tokens', () => {
    assert.equal(redact('authorization: Bearer abc.def-g_h', password), 'authorization: Bearer ***')
    assert.equal(redact('{"IdToken":"eyJhbGci.eyJzdWIi.c2ln"}', password), '{"IdToken":"***"}')
    assert.equal(redact('refresh=eyJjdHki..aXY.Ym9keQ.dGFn;', password), 'refresh=***;')
  })

  void it('leaves the rest of the text alone', () => {
    assert.equal(redact('expected 200, got 401', password), 'expected 200, got 401')
  })
})
