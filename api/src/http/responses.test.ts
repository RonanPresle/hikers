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

test('errorResponse includes issues when provided', () => {
  const issues = [{ path: 'name', message: 'Required' }]
  expect(errorResponse(400, 'Invalid trail', issues)).toEqual({
    statusCode: 400,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Invalid trail', issues }),
  })
})

test('errorResponse omits issues when given an empty array', () => {
  expect(errorResponse(400, 'Invalid trail', [])).toEqual({
    statusCode: 400,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: 'Invalid trail' }),
  })
})
