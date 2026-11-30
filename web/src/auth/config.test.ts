import { expect, test, vi } from 'vitest'
import { fetchAuthConfig } from './config.ts'

const validPayload = {
  userPoolId: 'ca-central-1_abc123',
  clientId: 'client-id-123',
  domain: 'hikers.auth.ca-central-1.amazoncognito.com',
  region: 'ca-central-1',
}

function mockFetcher(body: unknown, ok = true, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue({
    ok,
    status,
    json: () => Promise.resolve(body),
  } as Response)
}

test('fetchAuthConfig fetches /auth-config.json and returns config', async () => {
  const fetcher = mockFetcher(validPayload)

  const config = await fetchAuthConfig(fetcher)

  expect(fetcher).toHaveBeenCalledWith('/auth-config.json')
  expect(config).toEqual(validPayload)
})

test('fetchAuthConfig throws on non-OK HTTP response', async () => {
  const fetcher = mockFetcher({}, false, 500)

  await expect(fetchAuthConfig(fetcher)).rejects.toThrow(/500/)
})

test.each([
  ['null payload', null],
  ['missing userPoolId', { ...validPayload, userPoolId: undefined }],
  ['blank clientId', { ...validPayload, clientId: '   ' }],
  ['blank domain', { ...validPayload, domain: '' }],
  ['non-string region', { ...validPayload, region: 123 }],
])('fetchAuthConfig throws on %s', async (_label, payload) => {
  const fetcher = mockFetcher(payload)

  await expect(fetchAuthConfig(fetcher)).rejects.toThrow(/Invalid auth config/)
})

test('fetchAuthConfig strips leading https:// and trailing slashes from domain', async () => {
  const fetcher = mockFetcher({
    ...validPayload,
    domain: '  https://hikers.auth.ca-central-1.amazoncognito.com/  ',
  })

  const config = await fetchAuthConfig(fetcher)

  expect(config.domain).toBe('hikers.auth.ca-central-1.amazoncognito.com')
})
