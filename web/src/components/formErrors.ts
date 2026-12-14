import type { Conflict, Failed, Interrupted, Invalid } from '../api/hikersApi.ts'
import { errorLabel, issueLabel } from '../i18n/fr.ts'

/** A save's or a removal's outcome, whatever it returns once done. */
type Outcome = { kind: 'ok' } | Invalid | Conflict | Failed | Interrupted

/** What a trail or park form shows: a pill alert at the top and messages under each field. */
export type FormErrors = { form?: string; fields?: Record<string, string> }

/**
 * The errors to show for a save outcome, or null once saved (or when the session gate has taken over).
 * `failed` words a save that never got an answer from the API.
 */
export const formErrors = (outcome: Outcome, failed: string): FormErrors | null => {
  switch (outcome.kind) {
    case 'ok':
    case 'interrupted': return null
    case 'invalid': return { form: errorLabel(outcome.error), fields: Object.fromEntries(outcome.issues.map((issue) => [issue.path, issueLabel(issue)])) }
    case 'conflict': return { form: errorLabel(outcome.error) }
    case 'failed': return { form: failed }
  }
}

/** What a page's alert says about an outcome: why the API refused it, `failed` when it never answered, or null once done. */
export const refusalLabel = (outcome: Outcome, failed: string): string | null => formErrors(outcome, failed)?.form ?? null
