import { fireEvent, render, screen, within } from '@testing-library/react'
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
const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const renderPage = (...replies: Reply[]) => {
  const fetch = vi.fn((): Promise<Response> => {
    const reply = replies.shift() ?? [200, hikers]
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(jsonRes(...reply))
  })
  const api = createHikersApi({
    onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn(), fetch, getAccessToken: () => Promise.resolve('test-token'),
  })
  render(<HikersApiContext.Provider value={api}><HikersPage email="ronan@example.com" /></HikersApiContext.Provider>)
  return { fetch }
}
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
  renderPage()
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
