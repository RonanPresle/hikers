import { expect, test } from 'vitest'
import { errorResponse, jsonResponse } from './responses.ts'

test('jsonResponse returns status code, JSON content type, and serialized body', () => {
  expect(jsonResponse(201, { id: '1' })).toEqual({
    statusCode: 201,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: '1' }),
  })
})

test('errorResponse returns error body when issues are omitted', () => {
  expect(errorResponse(404, 'trail_not_found')).toEqual({
    statusCode: 404,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'trail_not_found' }),
  })
})

test('errorResponse includes issues when provided', () => {
  const issues = [{ path: 'name', code: 'too_short', min: 1 } as const]
  expect(errorResponse(400, 'invalid_trail', issues)).toEqual({
    statusCode: 400,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'invalid_trail', issues }),
  })
})

test('errorResponse omits issues when given an empty array', () => {
  expect(errorResponse(400, 'invalid_trail', [])).toEqual({
    statusCode: 400,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'invalid_trail' }),
  })
})
