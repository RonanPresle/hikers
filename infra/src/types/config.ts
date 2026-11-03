import { z } from 'zod'

export const ENVIRONMENTS = ['dev', 'rpesandbox'] as const

// Single source of truth: the type is inferred, validation happens at runtime.
export const hikersConfigSchema = z.object({
  env: z.enum(ENVIRONMENTS),
  app: z.string().min(1),
  account: z.string().regex(/^\d{12}$/, 'must be a 12-digit AWS account ID'),
  region: z.string(),
})

export type HikersConfig = z.infer<typeof hikersConfigSchema>
