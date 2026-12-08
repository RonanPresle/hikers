import type { SaveOutcome } from '../api/hikersApi.ts'

/** What a trail or park form shows: a pill alert at the top and messages under each field. */
export type FormErrors = { form?: string; fields?: Record<string, string> }

/** How a form words the failures of its save, in the UI's French. */
export type SaveMessages = { invalid: string; conflict: string; failed: string }

const INVALID_FIELD = 'Valeur invalide.'

/** The errors to show for a save outcome, or null once saved (or when the session gate has taken over). */
export const formErrors = (outcome: SaveOutcome<unknown>, messages: SaveMessages): FormErrors | null => {
  switch (outcome.kind) {
    case 'ok':
    case 'interrupted': return null
    case 'invalid': return { form: messages.invalid, fields: Object.fromEntries(outcome.fields.map((field) => [field, INVALID_FIELD])) }
    case 'conflict': return { form: messages.conflict }
    case 'failed': return { form: messages.failed }
  }
}
