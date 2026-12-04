import { z } from 'zod'
import type { ValidationIssue } from '../http/responses.ts'

export const trailInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  parkId: z.uuid(),
  lengthKm: z.number().finite().positive(),
  elevationGainM: z.number().finite().min(0).nullable().default(null),
})

export type TrailInput = z.infer<typeof trailInputSchema>

export const formatZodIssues = (error: z.ZodError): ValidationIssue[] =>
  error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }))
