import { z } from 'zod'

export const trailInputSchema = z.object({
  name: z.string().trim().min(1),
  parkId: z.string(),
  lengthKm: z.number(),
  elevationGainM: z.number().nullable(),
})

export type TrailInput = z.infer<typeof trailInputSchema>
