import type { SaveOutcome } from '../api/hikersApi.ts'

/** What a trail or park form shows: a pill alert at the top and messages under each field. */
export type FormErrors = { form?: string; fields?: Record<string, string> }

/** The errors to show for a save outcome, or null once saved (or when the session gate has taken over). */
export const formErrors = (outcome: SaveOutcome<unknown>, failedMessage: string): FormErrors | null => {
  switch (outcome.kind) {
    case 'ok':
    case 'interrupted': return null
    case 'invalid': return { form: outcome.message, fields: outcome.fields }
    case 'conflict': return { form: outcome.message }
    case 'failed': return { form: failedMessage }
  }
}
