import { expect, test } from 'vitest'
import { handler } from './get-trails.ts'
import { trails } from '../data/trails.ts'

test('responds with status 200', async () => {
  const response = await handler()
  expect(response.statusCode).toBe(200)
})

test('responds with a JSON content type', async () => {
  const response = await handler()
  expect(response.headers?.['content-type']).toBe('application/json')
})

test('responds with the trail list as the JSON body', async () => {
  const response = await handler()
  expect(JSON.parse(response.body ?? 'null')).toEqual(trails)
})
