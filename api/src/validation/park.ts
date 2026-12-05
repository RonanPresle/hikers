import { z } from 'zod'

export const parkInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
})

export type ParkInput = z.infer<typeof parkInputSchema>
