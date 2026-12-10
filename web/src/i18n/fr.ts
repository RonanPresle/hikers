import type { ApiIssue } from '../api/hikersApi.ts'
import { LOCALE } from '../locale.ts'

// The French wording of the API's error codes (docs/adr/0002-api-errors-are-codes.md).
const ERROR_LABELS = new Map(Object.entries({
  invalid_json: 'La demande est illisible.',
  invalid_park: "Ce parc n'est pas valide.",
  invalid_trail: "Ce sentier n'est pas valide.",
  invalid_hiker: "Ce randonneur n'est pas valide.",
  park_not_found: "Ce parc n'existe plus.",
  trail_not_found: "Ce sentier n'existe plus.",
  park_name_taken: 'Un parc avec ce nom existe déjà',
  trail_name_taken: 'Un sentier avec ce nom existe déjà dans ce parc',
  hiker_name_taken: 'Un randonneur avec ce nom existe déjà',
  hiker_not_found: "Ce randonneur n'existe plus.",
  hiker_changed: "Ce randonneur vient d'être modifié. Recharge la page, puis réessaie.",
  hiker_already_claimed: 'Ce randonneur est déjà lié à un autre profil.',
  hiker_link_changed: 'Ce lien vient de changer. Recharge la page, puis réessaie.',
  park_has_trails: 'Impossible de supprimer un parc qui contient encore des sentiers',
  forbidden: "Tu n'as pas le droit de faire ça.",
  internal_error: 'Une erreur est survenue sur le serveur.',
}))
const UNKNOWN_ERROR = 'Le serveur a refusé la demande.'

const number = (value: number) => value.toLocaleString(LOCALE)

/** The French label of an API error code, or a generic refusal for a code this web doesn't know. */
export const errorLabel = (code: string): string => ERROR_LABELS.get(code) ?? UNKNOWN_ERROR

/** Why `name` can't be removed: it is on `hikeCount` Hikes (the API's `hiker_on_hikes`). */
export const onHikesLabel = (name: string, hikeCount: number): string => hikeCount > 1
  ? `Impossible de supprimer « ${name} » : ${number(hikeCount)} sorties y sont associées. Supprime ou déplace d'abord ces sorties.`
  : `Impossible de supprimer « ${name} » : ${number(hikeCount)} sortie y est associée. Supprime ou déplace d'abord cette sortie.`

/** The French label shown under a field the API refused. */
export const issueLabel = (issue: ApiIssue): string => {
  switch (issue.code) {
    case 'too_short': return issue.min === 1 ? 'Obligatoire.' : `Au moins ${number(issue.min)} caractères.`
    case 'too_long': return `${number(issue.max)} caractères au maximum.`
    case 'too_small': return issue.inclusive ? `Doit être de ${number(issue.min)} ou plus.` : `Doit être supérieur à ${number(issue.min)}.`
    case 'too_big': return issue.inclusive ? `Doit être de ${number(issue.max)} ou moins.` : `Doit être inférieur à ${number(issue.max)}.`
    case 'invalid_type': return 'Type de valeur invalide.'
    case 'invalid_format': return 'Format invalide.'
    case 'unknown_field': return 'Champ inconnu.'
    case 'park_not_found': return "Ce parc n'existe plus."
    case 'invalid':
    case 'unknown': return 'Valeur invalide.'
  }
}
