import { expect, test } from 'vitest'
import { handler } from './get-trails.ts'

test('responds with status 200', async () => {
  const response = await handler()
  expect(response.statusCode).toBe(200)
})
