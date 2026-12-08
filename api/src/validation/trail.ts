import { z } from 'zod'

export const trailInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  parkId: z.uuid(),
  lengthKm: z.number().finite().positive(),
  elevationGainM: z.number().finite().min(0).nullable().default(null),
})

export type TrailInput = z.infer<typeof trailInputSchema>
