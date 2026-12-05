import { z } from 'zod'

export const parkInputSchema = z.object({
  name: z.string().trim(),
})

export type ParkInput = z.infer<typeof parkInputSchema>
