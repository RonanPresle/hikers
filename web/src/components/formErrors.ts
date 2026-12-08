import type { SaveOutcome } from '../api/hikersApi.ts'
import { errorLabel, issueLabel } from '../i18n/fr.ts'

/** What a trail or park form shows: a pill alert at the top and messages under each field. */
export type FormErrors = { form?: string; fields?: Record<string, string> }

/**
 * The errors to show for a save outcome, or null once saved (or when the session gate has taken over).
 * `failed` words a save that never got an answer from the API.
 */
export const formErrors = (outcome: SaveOutcome<unknown>, failed: string): FormErrors | null => {
  switch (outcome.kind) {
    case 'ok':
    case 'interrupted': return null
    case 'invalid': return { form: errorLabel(outcome.error), fields: Object.fromEntries(outcome.issues.map((issue) => [issue.path, issueLabel(issue)])) }
    case 'conflict': return { form: errorLabel(outcome.error) }
    case 'failed': return { form: failed }
  }
}
