import { z } from 'zod'

/** A new Hiker: only a name. Every new Hiker is regular and linked to no account. */
export const hikerInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
})

export type HikerInput = z.infer<typeof hikerInputSchema>

/** Whether a Hiker is occasional: the only field of its own write. */
export const hikerOccasionalSchema = z.strictObject({
  occasional: z.boolean(),
})
