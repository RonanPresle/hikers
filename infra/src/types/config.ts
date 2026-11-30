import { z } from 'zod'

export const ENVIRONMENTS = ['dev', 'rpesandbox'] as const

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function isAllowedCallbackUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value)
    return protocol === 'https:' || (protocol === 'http:' && LOOPBACK_HOSTS.has(hostname))
  } catch {
    return false
  }
}

// Single source of truth: the type is inferred, validation happens at runtime.
export const hikersConfigSchema = z.strictObject({
  env: z.enum(ENVIRONMENTS),
  // Used in every resource name, so S3-safe: lowercase, digits, dashes.
  app: z.string().regex(/^[a-z][a-z0-9-]*$/, 'must be lowercase letters, digits or dashes'),
  account: z.string().regex(/^\d{12}$/, 'must be a 12-digit AWS account ID'),
  region: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d$/, 'must be an AWS region code, e.g. ca-central-1'),
  authEnv: z.enum(ENVIRONMENTS).default('dev'),
  localCallbackUrls: z
    .array(z.url().refine(isAllowedCallbackUrl, 'must be an https URL or an http loopback URL'))
    .default([]),
})

export type HikersConfig = z.infer<typeof hikersConfigSchema>
