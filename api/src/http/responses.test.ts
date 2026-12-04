import { expect, test } from 'vitest'
import { jsonResponse } from './responses.ts'

test('jsonResponse returns status code, JSON content type, and serialized body', () => {
  expect(jsonResponse(201, { id: '1' })).toEqual({
    statusCode: 201,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: '1' }),
  })
})
