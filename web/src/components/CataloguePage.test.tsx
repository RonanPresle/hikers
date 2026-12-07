import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createHikersApi } from '../api/hikersApi.ts'
import { HikersApiContext } from '../api/HikersApiContext.ts'
import type { Park } from '../types/park.ts'
import type { Trail } from '../types/trail.ts'
import CataloguePage from './CataloguePage.tsx'

const parks: Park[] = [{ id: 'mont-royal', name: 'Parc du Mont-Royal' }, { id: 'bic', name: 'Parc national du Bic' }, { id: 'oka', name: "Parc national d'Oka" }]
const trails: Trail[] = [
  { id: 'trail-1', name: 'Mont Royal Loop', parkId: 'mont-royal', parkName: 'Parc du Mont-Royal', lengthKm: 5.2, elevationGainM: 180 },
  { id: 'trail-2', name: 'Le Pic-Champlain', parkId: 'bic', parkName: 'Parc national du Bic', lengthKm: 6, elevationGainM: null },
]

type Reply = [status: number, body: unknown] | Error | 'pending'
type Replies = Record<string, Reply | Reply[]>
const isQueue = (r: Reply | Reply[]): r is Reply[] => Array.isArray(r) && typeof r[0] !== 'number'
const jsonRes = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status })
/** A fake API server: GET lists answer with the fixtures unless `replies` overrides "METHOD /path" (a list answers in turn). */
const fakeFetch = (replies: Replies) => vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const path = input instanceof Request ? input.url : String(input)
  const planned = replies[`${init?.method ?? 'GET'} ${path}`]
  const reply = planned && isQueue(planned) ? planned.shift() : planned
  if (reply === 'pending') return new Promise(() => {})
  if (reply instanceof Error) return Promise.reject(reply)
  if (reply) return Promise.resolve(jsonRes(...reply))
  return Promise.resolve(jsonRes(200, path === '/api/parks' ? parks : trails))
})
const access = { onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn() }

const renderPage = ({ canEdit = true, replies = {} }: { canEdit?: boolean; replies?: Replies } = {}) => {
  const fetch = fakeFetch(replies)
  const api = createHikersApi({ ...access, fetch, getAccessToken: () => Promise.resolve('test-token') })
  const page = (props: { canEdit: boolean; notEditor: boolean }) => <HikersApiContext.Provider value={api}><CataloguePage {...props} /></HikersApiContext.Provider>
  const { rerender } = render(page({ canEdit, notEditor: false }))
  return { fetch, loseEditorRights: () => rerender(page({ canEdit: false, notEditor: true })) }
}
const tab = (name: RegExp) => screen.getByRole('radio', { name })
const openParksTab = async () => fireEvent.click(await screen.findByRole('radio', { name: /^Parks/ }))
const closest = <K extends keyof HTMLElementTagNameMap>(element: Element, selector: K) => {
  const found = element.closest(selector)
  if (!found) throw new Error(`No ${selector} around the element`)
  return found
}
const form = () => closest(screen.getByRole('button', { name: 'Save' }), 'form')
const fill = (label: string, value: string) => fireEvent.change(within(form()).getByLabelText(label), { target: { value } })
const row = (name: string) => closest(screen.getByRole('cell', { name }), 'tr')
const confirmDelete = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

afterEach(() => vi.clearAllMocks())

test('shows the Catalogue title, then the Trails tab with both counts once loaded', async () => {
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: 'Catalogue' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading catalogue…')
  expect(screen.getByText('Every trail we hike, grouped by park.')).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(within(screen.getByRole('radiogroup', { name: 'Catalogue' })).getAllByRole('radio')).toHaveLength(2)
  expect(tab(/^Trails/)).toHaveAccessibleName('Trails (2)')
  expect(tab(/^Trails/)).toBeChecked()
  expect(tab(/^Parks/)).toHaveAccessibleName('Parks (3)')
})
test('switches to the Parks tab', async () => {
  renderPage()
  await openParksTab()
  expect(screen.getByRole('cell', { name: "Parc national d'Oka" })).toBeInTheDocument()
  expect(screen.queryByRole('cell', { name: 'Mont Royal Loop' })).not.toBeInTheDocument()
  expect(tab(/^Parks/)).toBeChecked()
})
test('counts every trail whatever the park filter', async () => {
  renderPage()
  fireEvent.change(await screen.findByLabelText('Park'), { target: { value: 'bic' } })
  expect(screen.queryByRole('cell', { name: 'Mont Royal Loop' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Le Pic-Champlain' })).toBeInTheDocument()
  expect(tab(/^Trails/)).toHaveAccessibleName('Trails (2)')
})
test('gives an Editor the add button of the active tab and row actions', async () => {
  renderPage()
  expect(await screen.findByRole('button', { name: 'Add trail' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add park' })).not.toBeInTheDocument()
  expect(within(row('Mont Royal Loop')).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  await openParksTab()
  expect(screen.getByRole('button', { name: 'Add park' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add trail' })).not.toBeInTheDocument()
})
test('shows a Viewer both tabs without any write action', async () => {
  renderPage({ canEdit: false })
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add|Edit|Delete/ })).not.toBeInTheDocument()
  await openParksTab()
  expect(screen.getByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add|Edit|Delete/ })).not.toBeInTheDocument()
})
test('shows the empty states of both tabs without the park filter', async () => {
  renderPage({ replies: { 'GET /api/trails': [200, []], 'GET /api/parks': [200, []] } })
  expect(await screen.findByText('No trails yet.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Park')).not.toBeInTheDocument()
  await openParksTab()
  expect(screen.getByText('No parks yet.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
test.each(['GET /api/trails', 'GET /api/parks'])('shows one load error when %s fails and Retry reloads both lists', async (failing) => {
  const { fetch } = renderPage({ replies: { [failing]: [[500, {}]] } })
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Could not load the catalogue.')
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(4)
})
test('reports a 401 while loading to the session gate without an alert', async () => {
  renderPage({ replies: { 'GET /api/trails': [401, {}] } })
  await waitFor(() => expect(access.onSessionExpired).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
const parkTrailCount = (park: string) => within(row(park)).getAllByRole('cell')[1].textContent
test('shows how many trails each park has, read-only for a Viewer', async () => {
  renderPage({ canEdit: false })
  await openParksTab()
  expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Trails'])
  expect([parkTrailCount('Parc national du Bic'), parkTrailCount("Parc national d'Oka")]).toEqual(['1', '0'])
})
test('creates a trail and counts it', async () => {
  const created: Trail = { id: 'trail-3', name: 'Sentier du Lac', parkId: 'oka', parkName: "Parc national d'Oka", lengthKm: 4, elevationGainM: null }
  const { fetch } = renderPage({ replies: { 'POST /api/trails': [201, created] } })
  fireEvent.click(await screen.findByRole('button', { name: 'Add trail' }))
  fill('Name', 'Sentier du Lac'); fill('Park', 'oka'); fill('Length (km)', '4')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Sentier du Lac' })).toBeInTheDocument()
  expect(tab(/^Trails/)).toHaveAccessibleName('Trails (3)')
  await openParksTab()
  expect(parkTrailCount("Parc national d'Oka")).toBe('1')
  expect(fetch).toHaveBeenCalledWith('/api/trails', expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'Sentier du Lac', parkId: 'oka', lengthKm: 4, elevationGainM: null }) }))
})
test('moves a trail to another park and recounts both', async () => {
  renderPage({ replies: { 'PUT /api/trails/trail-1': [200, { ...trails[0], parkId: 'bic', parkName: 'Parc national du Bic' }] } })
  await screen.findByRole('cell', { name: 'Mont Royal Loop' })
  fireEvent.click(within(row('Mont Royal Loop')).getByRole('button', { name: 'Edit' }))
  fill('Park', 'bic')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument())
  await openParksTab()
  expect([parkTrailCount('Parc du Mont-Royal'), parkTrailCount('Parc national du Bic')]).toEqual(['0', '2'])
})
test('edits a trail and keeps the form open on a conflict', async () => {
  renderPage({ replies: { 'PUT /api/trails/trail-1': [[409, { error: 'A trail with this name already exists in this park' }], [200, { ...trails[0], name: 'Mont Royal Summit' }]] } })
  await screen.findByRole('cell', { name: 'Mont Royal Loop' })
  fireEvent.click(within(row('Mont Royal Loop')).getByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await within(form()).findByRole('alert')).toHaveTextContent('A trail with this name already exists in this park')
  fill('Name', 'Mont Royal Summit')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Mont Royal Summit' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
})
test('deletes a trail after confirmation', async () => {
  const { fetch } = renderPage({ replies: { 'DELETE /api/trails/trail-1': [204, null] } })
  await screen.findByRole('cell', { name: 'Mont Royal Loop' })
  fireEvent.click(within(row('Mont Royal Loop')).getByRole('button', { name: 'Delete' }))
  expect(screen.getByRole('dialog', { name: 'Delete "Mont Royal Loop"?' })).toBeInTheDocument()
  confirmDelete()
  await waitFor(() => expect(screen.queryByRole('cell', { name: 'Mont Royal Loop' })).not.toBeInTheDocument())
  expect(tab(/^Trails/)).toHaveAccessibleName('Trails (1)')
  await openParksTab()
  expect(parkTrailCount('Parc du Mont-Royal')).toBe('0')
  expect(fetch).toHaveBeenCalledWith('/api/trails/trail-1', { method: 'DELETE', headers: { Authorization: 'Bearer test-token' } })
})
test.each([
  ['Cancel', () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))],
  ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
])('closes the delete confirmation on %s without calling the API and refocuses Delete', async (_how, close) => {
  const { fetch } = renderPage()
  await screen.findByRole('cell', { name: 'Mont Royal Loop' })
  const deleteButton = within(row('Mont Royal Loop')).getByRole('button', { name: 'Delete' })
  deleteButton.focus()
  fireEvent.click(deleteButton)
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })).toHaveFocus()
  close()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(deleteButton).toHaveFocus()
  expect(fetch).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('shows a failed trail deletion in a dismissible page banner', async () => {
  renderPage({ replies: { 'DELETE /api/trails/trail-1': new Error('offline') } })
  await screen.findByRole('cell', { name: 'Mont Royal Loop' })
  fireEvent.click(within(row('Mont Royal Loop')).getByRole('button', { name: 'Delete' }))
  confirmDelete()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Could not delete trail. Please try again.')
  expect(screen.getByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
test('shows the server refusal to delete a park that has trails', async () => {
  renderPage({ replies: { 'DELETE /api/parks/bic': [409, { error: 'Cannot delete a park that still has trails' }] } })
  await openParksTab()
  fireEvent.click(within(row('Parc national du Bic')).getByRole('button', { name: 'Delete' }))
  confirmDelete()
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot delete a park that still has trails')
  expect(screen.getByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
})
test('offers a created park in the trail form and drops a deleted one', async () => {
  renderPage({ replies: { 'POST /api/parks': [201, { id: 'jacques-cartier', name: 'Parc de la Jacques-Cartier' }], 'DELETE /api/parks/oka': [204, null] } })
  await openParksTab()
  fireEvent.click(screen.getByRole('button', { name: 'Add park' }))
  fill('Name', 'Parc de la Jacques-Cartier')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Parc de la Jacques-Cartier' })).toBeInTheDocument()
  fireEvent.click(within(row("Parc national d'Oka")).getByRole('button', { name: 'Delete' }))
  confirmDelete()
  await waitFor(() => expect(screen.queryByRole('cell', { name: "Parc national d'Oka" })).not.toBeInTheDocument())
  fireEvent.click(tab(/^Trails/))
  fireEvent.click(screen.getByRole('button', { name: 'Add trail' }))
  const options = within(within(form()).getByLabelText('Park')).getAllByRole('option').map((o) => o.textContent)
  expect(options).toContain('Parc de la Jacques-Cartier')
  expect(options).not.toContain("Parc national d'Oka")
})
test('shows a renamed park on its trails without a reload', async () => {
  const { fetch } = renderPage({ replies: { 'PUT /api/parks/bic': [200, { id: 'bic', name: 'Parc du Bic' }] } })
  await openParksTab()
  fireEvent.click(within(row('Parc national du Bic')).getByRole('button', { name: 'Edit' }))
  fill('Name', 'Parc du Bic')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Parc du Bic' })).toBeInTheDocument()
  fireEvent.click(tab(/^Trails/))
  expect(within(row('Le Pic-Champlain')).getByRole('cell', { name: 'Parc du Bic' })).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(3)
})
test('closes forms, hides actions and shows a dismissible notice when Editor rights are lost', async () => {
  const { loseEditorRights } = renderPage()
  await openParksTab()
  fireEvent.click(screen.getByRole('button', { name: 'Add park' }))
  loseEditorRights()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add|Edit|Delete/ })).not.toBeInTheDocument()
  expect(tab(/^Parks/)).toBeChecked()
  const notice = screen.getByRole('status')
  expect(notice).toHaveTextContent('You can no longer edit Hikers.')
  fireEvent.click(within(notice).getByRole('button', { name: 'Dismiss' }))
  expect(screen.queryByText('You can no longer edit Hikers.')).not.toBeInTheDocument()
})
