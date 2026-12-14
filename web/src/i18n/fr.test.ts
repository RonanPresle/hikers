import { expect, test } from 'vitest'
import { errorLabel, issueLabel, onHikesLabel } from './fr.ts'

test.each([
  [{ path: 'name', code: 'too_short', min: 1 }, 'Obligatoire.'],
  [{ path: 'name', code: 'too_short', min: 3 }, 'Au moins 3 caractères.'],
  [{ path: 'lengthKm', code: 'too_small', min: 0, inclusive: false }, 'Doit être supérieur à 0.'],
  [{ path: 'elevationGainM', code: 'too_small', min: 0.5, inclusive: true }, 'Doit être de 0,5 ou plus.'],
  [{ path: 'lengthKm', code: 'too_big', max: 100, inclusive: false }, 'Doit être inférieur à 100.'],
  [{ path: 'parkId', code: 'park_not_found' }, "Ce parc n'existe plus."],
] as const)('words the issue %j in French', (issue, label) => {
  expect(issueLabel(issue)).toBe(label)
})

test.each([
  ['park_name_taken', 'Un parc avec ce nom existe déjà'],
  ['hiker_name_taken', 'Un randonneur avec ce nom existe déjà'],
  ['invalid_hiker', "Ce randonneur n'est pas valide."],
  ['hiker_not_found', "Ce randonneur n'existe plus."],
  ['hiker_changed', "Ce randonneur vient d'être modifié. Recharge la page, puis réessaie."],
  ['hiker_already_claimed', 'Ce randonneur est déjà lié à un autre profil.'],
  ['hiker_link_changed', 'Ce lien vient de changer. Recharge la page, puis réessaie.'],
  ['a_code_added_later', 'Le serveur a refusé la demande.'],
  ['', 'Le serveur a refusé la demande.'],
  ['constructor', 'Le serveur a refusé la demande.'],
])('words the error code %j in French', (code, label) => {
  expect(errorLabel(code)).toBe(label)
})

test.each([
  [1, "Impossible de supprimer « Zoé » : 1 sortie y est associée. Supprime ou déplace d'abord cette sortie."],
  [3, "Impossible de supprimer « Zoé » : 3 sorties y sont associées. Supprime ou déplace d'abord ces sorties."],
])('words the refusal to remove a Hiker on %i Hikes in French', (count, label) => {
  expect(onHikesLabel('Zoé', count)).toBe(label)
})
