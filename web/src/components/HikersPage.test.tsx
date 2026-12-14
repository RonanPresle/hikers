import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createHikersApi } from '../api/hikersApi.ts'
import { HikersApiContext } from '../api/HikersApiContext.ts'
import type { Hiker } from '../types/hiker.ts'
import HikersPage from './HikersPage.tsx'

const hiker = (id: string, name: string, extra: Partial<Hiker> = {}): Hiker =>
  ({ id, name, occasional: false, hikeCount: 0, linked: false, mine: false, ...extra })
const hikers = [
  hiker('h1', 'Ronan', { linked: true, mine: true }),
  hiker('h2', 'Alex', { linked: true, hikeCount: 2 }),
  hiker('h3', 'Bea'),
  hiker('h4', 'Zoé', { occasional: true }),
]

type Reply = [status: number, body: unknown] | Error
const jsonRes = (status: number, body: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })
const renderAs = (canEdit: boolean, ...replies: Reply[]) => {
  const fetch = vi.fn((): Promise<Response> => {
    const reply = replies.shift() ?? [200, hikers]
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(jsonRes(...reply))
  })
  const api = createHikersApi({
    onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn(), fetch, getAccessToken: () => Promise.resolve('test-token'),
  })
  const page = (props: { canEdit: boolean; notEditor: boolean }) =>
    <HikersApiContext.Provider value={api}><HikersPage email="ronan@example.com" {...props} /></HikersApiContext.Provider>
  const { rerender } = render(page({ canEdit, notEditor: false }))
  return { fetch, loseEditorRights: () => rerender(page({ canEdit: false, notEditor: true })) }
}
const renderPage = (...replies: Reply[]) => renderAs(true, ...replies)
const group = (name: string) => screen.getByRole('region', { name })
const names = (region: HTMLElement) => within(region).queryAllByRole('listitem').map((item) => within(item).getByRole('heading', { level: 3 }).textContent)

afterEach(() => vi.clearAllMocks())

test('shows the title and subtitle, then the regular Hikers and the Occasional Hikers apart, in the API order', async () => {
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: 'Randonneurs' })).toBeInTheDocument()
  expect(screen.getByText("Tous ceux qui sont venus avec nous. Un randonneur peut être lié à un profil, c'est-à-dire un compte qui se connecte à Hikers.")).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Chargement des randonneurs…')
  const regulars = await screen.findByRole('region', { name: 'Habituels' })
  expect(within(regulars).getByText('3 · proposés en premier quand on ajoute une sortie')).toBeInTheDocument()
  expect(names(regulars)).toEqual(['Ronan', 'Alex', 'Bea'])
  const occasionals = group('Occasionnels')
  expect(within(occasionals).getByText('1 · rangés à part, derrière « + occasionnels » dans « Qui était là »')).toBeInTheDocument()
  expect(names(occasionals)).toEqual(['Zoé'])
})

test('shows each Hiker by name with its initial, its Hikes and its profile, never as « moi »', async () => {
  renderAs(false)
  const row = (name: string) => {
    const item = screen.getByRole('heading', { level: 3, name }).closest('li')
    if (!item) throw new Error(`No row for ${name}`)
    return item
  }
  await screen.findByRole('region', { name: 'Habituels' })
  expect(row('Ronan')).toHaveTextContent(/^RRonanAucune sortieC'est toi · ronan@example\.com$/)
  expect(row('Alex')).toHaveTextContent(/^AAlex2 sortiesLié à un profil$/)
  expect(row('Zoé')).toHaveTextContent(/^ZZoéAucune sortieAucun profil lié$/)
  expect(screen.queryByText(/\bmoi\b/i)).not.toBeInTheDocument()
})

test('says nobody is there yet in each group when there are no Hikers', async () => {
  renderPage([200, []])
  for (const name of ['Habituels', 'Occasionnels']) {
    const region = await screen.findByRole('region', { name })
    expect(within(region).getByText(/^0 · /)).toBeInTheDocument()
    expect(within(region).getByText("Personne pour l'instant.")).toBeInTheDocument()
    expect(within(region).queryAllByRole('listitem')).toEqual([])
  }
})

test('offers to retry when the Hikers cannot be loaded', async () => {
  const { fetch } = renderPage(new Error('offline'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les randonneurs.')
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  expect(await screen.findByRole('region', { name: 'Habituels' })).toBeInTheDocument()
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
  expect(fetch).toHaveBeenCalledTimes(2)
})

const openAddForm = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un randonneur' }))
  return screen.getByRole('dialog', { name: 'Ajouter un randonneur' })
}
const addHiker = (dialog: HTMLElement, name: string) => {
  fireEvent.change(within(dialog).getByLabelText('Nom'), { target: { value: name } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
}

test('an Editor adds a Hiker, who joins the regular Hikers in list order', async () => {
  const aude = hiker('h5', 'Aude')
  const { fetch } = renderPage([200, hikers], [201, aude])
  addHiker(await openAddForm(), '  Aude ')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers', expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'Aude' }) }))
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Aude', 'Bea'])
  expect(within(group('Habituels')).getByText(/^4 · /)).toBeInTheDocument()
})

test('keeps the form open with the API wording when the name is taken', async () => {
  renderPage([200, hikers], [409, { error: 'hiker_name_taken' }])
  const dialog = await openAddForm()
  addHiker(dialog, 'bea')
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Un randonneur avec ce nom existe déjà')
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test('says the Hiker could not be saved when the API cannot be reached', async () => {
  renderPage([200, hikers], new Error('offline'))
  const dialog = await openAddForm()
  addHiker(dialog, 'Aude')
  expect(await within(dialog).findByRole('alert')).toHaveTextContent("Impossible d'enregistrer le randonneur. Réessaie.")
})

test('gives a Viewer no way to add a Hiker', async () => {
  renderAs(false)
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: 'Ajouter un randonneur' })).not.toBeInTheDocument()
})

test('closes the form and says so when the person is no longer an Editor', async () => {
  const { loseEditorRights } = renderPage()
  await openAddForm()
  loseEditorRights()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ajouter un randonneur' })).not.toBeInTheDocument()
  const notice = screen.getByRole('status')
  expect(notice).toHaveTextContent('Tu ne peux plus modifier Hikers.')
  fireEvent.click(within(notice).getByRole('button', { name: 'Fermer' }))
  expect(screen.queryByText('Tu ne peux plus modifier Hikers.')).not.toBeInTheDocument()
})

const rowOf = (name: string) => {
  const item = screen.getByRole('heading', { level: 3, name }).closest('li')
  if (!item) throw new Error(`No row for ${name}`)
  return item
}
const askToRemove = async (name: string) => {
  await screen.findByRole('region', { name: 'Habituels' })
  fireEvent.click(within(rowOf(name)).getByRole('button', { name: 'Supprimer' }))
  return screen.getByRole('dialog', { name: `Supprimer « ${name} » ?` })
}

test('an Editor removes a Hiker after confirming', async () => {
  const { fetch } = renderPage([200, hikers], [204, undefined])
  const dialog = await askToRemove('Bea')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h3', expect.objectContaining({ method: 'DELETE' }))
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex'])
  expect(within(group('Habituels')).getByText(/^2 · /)).toBeInTheDocument()
})

test('keeps the Hiker when the removal is cancelled', async () => {
  const { fetch } = renderPage()
  fireEvent.click(within(await askToRemove('Bea')).getByRole('button', { name: 'Annuler' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
  expect(fetch).toHaveBeenCalledOnce()
})

test('greys out removing a Hiker on Hikes, and says why instead of asking', async () => {
  const { fetch } = renderPage()
  await screen.findByRole('region', { name: 'Habituels' })
  const why = "Impossible de supprimer « Alex » : 2 sorties y sont associées. Supprime ou déplace d'abord ces sorties."
  const remove = within(rowOf('Alex')).getByRole('button', { name: 'Supprimer' })
  expect(remove).toHaveAttribute('aria-disabled', 'true')
  expect(remove).toHaveAttribute('title', why)
  expect(within(rowOf('Bea')).getByRole('button', { name: 'Supprimer' })).toHaveAttribute('aria-disabled', 'false')
  fireEvent.click(remove)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  const banner = screen.getByRole('alert')
  expect(banner).toHaveTextContent(why)
  fireEvent.click(within(banner).getByRole('button', { name: 'Fermer' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledOnce()
})

test('keeps the Hiker and says how many Hikes they are on when the API refuses', async () => {
  renderPage([200, hikers], [409, { error: 'hiker_on_hikes', hikeCount: 1 }])
  fireEvent.click(within(await askToRemove('Bea')).getByRole('button', { name: 'Supprimer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("Impossible de supprimer « Bea » : 1 sortie y est associée. Supprime ou déplace d'abord cette sortie.")
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test.each([
  [404, 'hiker_not_found', "Ce randonneur n'existe plus."],
  [409, 'hiker_changed', "Ce randonneur vient d'être modifié. Recharge la page, puis réessaie."],
])('says why the API refused the removal with %i %s', async (status, error, label) => {
  renderPage([200, hikers], [status, { error }])
  fireEvent.click(within(await askToRemove('Bea')).getByRole('button', { name: 'Supprimer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(label)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('says the Hiker could not be removed when the API cannot be reached', async () => {
  renderPage([200, hikers], new Error('offline'))
  fireEvent.click(within(await askToRemove('Bea')).getByRole('button', { name: 'Supprimer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de supprimer le randonneur. Réessaie.')
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test('gives a Viewer no way to remove a Hiker', async () => {
  renderAs(false)
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
})

test('closes the confirmation when the person is no longer an Editor', async () => {
  const { loseEditorRights } = renderPage()
  await askToRemove('Bea')
  loseEditorRights()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
})

const openRenameForm = async (name: string) => {
  await screen.findByRole('region', { name: 'Habituels' })
  fireEvent.click(within(rowOf(name)).getByRole('button', { name: 'Modifier' }))
  return screen.getByRole('dialog', { name: 'Modifier le randonneur' })
}

test('an Editor renames a Hiker from a form that starts with their name', async () => {
  const { fetch } = renderPage([200, hikers], [200, hiker('h3', 'Aude')])
  const dialog = await openRenameForm('Bea')
  expect(within(dialog).getByLabelText('Nom')).toHaveValue('Bea')
  addHiker(dialog, ' Aude ')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h3', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ name: 'Aude' }) }))
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Aude'])
})

test('keeps the rename form open with the API wording when the name is taken', async () => {
  renderPage([200, hikers], [409, { error: 'hiker_name_taken' }])
  const dialog = await openRenameForm('Bea')
  addHiker(dialog, 'alex')
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Un randonneur avec ce nom existe déjà')
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test('gives a Viewer no way to rename a Hiker', async () => {
  renderAs(false)
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: 'Modifier' })).not.toBeInTheDocument()
})

test('closes the rename form when the person is no longer an Editor', async () => {
  const { loseEditorRights } = renderPage()
  await openRenameForm('Bea')
  loseEditorRights()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

const toggleOccasional = async (name: string, label: 'Rendre occasionnel' | 'Rendre habituel') => {
  await screen.findByRole('region', { name: 'Habituels' })
  fireEvent.click(within(rowOf(name)).getByRole('button', { name: label }))
}

test('an Editor makes a Hiker occasional at once, and the row moves to the Occasional Hikers', async () => {
  const { fetch } = renderPage([200, hikers], [200, hiker('h3', 'Bea', { occasional: true })])
  await toggleOccasional('Bea', 'Rendre occasionnel')
  await waitFor(() => expect(names(group('Occasionnels'))).toEqual(['Bea', 'Zoé']))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h3/occasional', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ occasional: true }) }))
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex'])
  expect(within(rowOf('Bea')).getByRole('button', { name: 'Rendre habituel' })).toBeInTheDocument()
})

test('an Editor makes an Occasional Hiker regular again, back in list order', async () => {
  const { fetch } = renderPage([200, hikers], [200, hiker('h4', 'Zoé')])
  await toggleOccasional('Zoé', 'Rendre habituel')
  await waitFor(() => expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea', 'Zoé']))
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h4/occasional', expect.objectContaining({ body: JSON.stringify({ occasional: false }) }))
  expect(within(group('Occasionnels')).getByText("Personne pour l'instant.")).toBeInTheDocument()
})

test('keeps the Hiker in its group and says so when the change cannot be saved', async () => {
  renderPage([200, hikers], new Error('offline'))
  await toggleOccasional('Bea', 'Rendre occasionnel')
  expect(await screen.findByRole('alert')).toHaveTextContent("Impossible d'enregistrer le randonneur. Réessaie.")
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test('keeps the Hiker in its group and says why when the API refuses the change', async () => {
  renderPage([200, hikers], [404, { error: 'hiker_not_found' }])
  await toggleOccasional('Bea', 'Rendre occasionnel')
  expect(await screen.findByRole('alert')).toHaveTextContent("Ce randonneur n'existe plus.")
  expect(names(group('Habituels'))).toEqual(['Ronan', 'Alex', 'Bea'])
})

test('gives a Viewer no way to make a Hiker occasional or regular', async () => {
  renderAs(false)
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: /^Rendre / })).not.toBeInTheDocument()
})

const unclaimed = hikers.map((h) => ({ ...h, linked: h.id === 'h2', mine: false }))
const claimButton = (name: string) => within(rowOf(name)).queryByRole('button', { name: "C'est moi" })
const claim = (name: string) => fireEvent.click(within(rowOf(name)).getByRole('button', { name: "C'est moi" }))

test('offers « C\'est moi » first, only on Hikers linked to no profile, saying which Hiker the link leaves', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'Habituels' })
  expect(['Ronan', 'Alex', 'Bea', 'Zoé'].map((name) => claimButton(name) !== null)).toEqual([false, false, true, true])
  expect(within(rowOf('Bea')).getAllByRole('button')[0]).toBe(claimButton('Bea'))
  expect(claimButton('Bea')).toHaveAttribute('title', 'Lier à ton profil (ronan@example.com). Ronan ne sera plus lié à ton profil.')
})

test('an Editor claims a Hiker at once: the link moves from their old Hiker, and their own Hiker leads its group', async () => {
  const { fetch } = renderPage([200, hikers], [200, hiker('h3', 'Bea', { linked: true, mine: true })])
  await screen.findByRole('region', { name: 'Habituels' })
  claim('Bea')
  await waitFor(() => expect(names(group('Habituels'))).toEqual(['Bea', 'Alex', 'Ronan']))
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h3/claim', expect.objectContaining({ method: 'POST' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(rowOf('Bea')).toHaveTextContent("C'est toi · ronan@example.com")
  expect(rowOf('Ronan')).toHaveTextContent('Aucun profil lié')
  expect(claimButton('Ronan')).toBeInTheDocument()
})

test('tells an Editor with no Hiker to find themselves, until they claim one', async () => {
  renderPage([200, unclaimed], [200, hiker('h4', 'Zoé', { occasional: true, linked: true, mine: true })])
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.getByRole('status')).toHaveTextContent(
    "Ton profil (ronan@example.com) n'est lié à aucun randonneur. Trouve-toi dans la liste et choisis « C'est moi ».",
  )
  expect(claimButton('Zoé')).toHaveAttribute('title', 'Lier à ton profil (ronan@example.com)')
  claim('Zoé')
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
})

test('gives a Viewer no « C\'est moi » and no notice, even with no Hiker', async () => {
  renderAs(false, [200, unclaimed])
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: "C'est moi" })).not.toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test.each([
  ['a Hiker another account claimed meanwhile', [409, { error: 'hiker_already_claimed' }], 'Ce randonneur est déjà lié à un autre profil.'],
  ['an unreachable API', new Error('offline'), "Impossible d'enregistrer le randonneur. Réessaie."],
] as const)('keeps the links as they were and says why after %s', async (_case, reply, alert) => {
  renderPage([200, hikers], reply instanceof Error ? reply : [...reply])
  await screen.findByRole('region', { name: 'Habituels' })
  claim('Bea')
  expect(await screen.findByRole('alert')).toHaveTextContent(alert)
  expect(rowOf('Ronan')).toHaveTextContent("C'est toi · ronan@example.com")
  expect(claimButton('Bea')).toBeInTheDocument()
})

const unlinkButton = (name: string) => within(rowOf(name)).queryByRole('button', { name: 'Délier' })
const askToUnlink = async (name: string) => {
  await screen.findByRole('region', { name: 'Habituels' })
  fireEvent.click(within(rowOf(name)).getByRole('button', { name: 'Délier' }))
  return screen.getByRole('dialog', { name: `Délier ${name} ?` })
}

test('offers « Délier » first, only on Hikers linked to a profile, whoever\'s it is', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'Habituels' })
  expect(['Ronan', 'Alex', 'Bea', 'Zoé'].map((name) => unlinkButton(name) !== null)).toEqual([true, true, false, false])
  expect(within(rowOf('Alex')).getAllByRole('button')[0]).toBe(unlinkButton('Alex'))
})

test('an Editor unlinks another profile\'s Hiker after confirming, and can then claim it', async () => {
  const { fetch } = renderPage([200, hikers], [200, hiker('h2', 'Alex', { hikeCount: 2 })])
  const dialog = await askToUnlink('Alex')
  expect(dialog).toHaveTextContent('Le profil ne sera plus associé à Alex. Les sorties et les notes restent sur la fiche du randonneur.')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Délier' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(fetch).toHaveBeenLastCalledWith('/api/hikers/h2/claim', expect.objectContaining({ method: 'DELETE' }))
  expect(rowOf('Alex')).toHaveTextContent('Aucun profil lié')
  expect(unlinkButton('Alex')).not.toBeInTheDocument()
  expect(claimButton('Alex')).toBeInTheDocument()
})

test('an Editor unlinks their own Hiker, and is told again to find themselves', async () => {
  renderPage([200, hikers], [200, hiker('h1', 'Ronan')])
  const dialog = await askToUnlink('Ronan')
  expect(dialog).toHaveTextContent('Tu ne seras plus associé à Ronan. Ses sorties et ses notes restent sur sa fiche.')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Délier' }))
  expect(await screen.findByRole('status')).toHaveTextContent("Ton profil (ronan@example.com) n'est lié à aucun randonneur.")
  expect(rowOf('Ronan')).toHaveTextContent('Aucun profil lié')
})

test('keeps the link when the unlink is cancelled', async () => {
  const { fetch } = renderPage()
  fireEvent.click(within(await askToUnlink('Alex')).getByRole('button', { name: 'Annuler' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(rowOf('Alex')).toHaveTextContent('Lié à un profil')
  expect(fetch).toHaveBeenCalledOnce()
})

test.each([
  ['a link that changed meanwhile', [409, { error: 'hiker_link_changed' }], 'Ce lien vient de changer. Recharge la page, puis réessaie.'],
  ['an unreachable API', new Error('offline'), 'Impossible de délier le randonneur. Réessaie.'],
] as const)('keeps the link and says why after %s', async (_case, reply, alert) => {
  renderPage([200, hikers], reply instanceof Error ? reply : [...reply])
  fireEvent.click(within(await askToUnlink('Alex')).getByRole('button', { name: 'Délier' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(alert)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(rowOf('Alex')).toHaveTextContent('Lié à un profil')
})

test('gives a Viewer no « Délier »', async () => {
  renderAs(false)
  await screen.findByRole('region', { name: 'Habituels' })
  expect(screen.queryByRole('button', { name: 'Délier' })).not.toBeInTheDocument()
})

test('closes the unlink confirmation when the person is no longer an Editor', async () => {
  const { loseEditorRights } = renderPage()
  await askToUnlink('Alex')
  loseEditorRights()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
