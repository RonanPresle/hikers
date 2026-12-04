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
  expect(errorResponse(404, 'Not found')).toEqual({
    statusCode: 404,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Not found' }),
  })
})
