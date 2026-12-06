import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({ fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn() }))
vi.mock('aws-amplify/auth', () => authMocks)

import { createHikersApi } from '../api/hikersApi.ts'
import { HikersApiContext } from '../api/HikersApiContext.ts'
import type { Park } from '../types/park.ts'
import ParksPage from './ParksPage.tsx'

const apiParks: Park[] = [{ id: 'bic', name: 'Parc national du Bic' }]
const fetchMock = vi.fn()
const access = { onSessionExpired: vi.fn(), onNoAccess: vi.fn(), onNotEditor: vi.fn() }
const renderPage = () => render(
  <HikersApiContext.Provider value={createHikersApi({ ...access, fetch: fetchMock, getAccessToken: async () => (await authMocks.fetchAuthSession()).tokens?.accessToken?.toString() })}>
    <ParksPage />
  </HikersApiContext.Provider>)
const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const mockSession = (token: string | null = 'test-token') =>
  authMocks.fetchAuthSession.mockResolvedValue({ tokens: token ? { accessToken: { toString: () => token } } : undefined })
const mockApi = (save?: [number, unknown] | Error) =>
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    init?.method && save ? (save instanceof Error ? Promise.reject(save) : Promise.resolve(jsonRes(...save))) : Promise.resolve(jsonRes(200, apiParks)))
const submitEdit = async (save: [number, unknown] | Error) => {
  mockApi(save); renderPage(); fireEvent.click(await screen.findByRole('button', { name: 'Edit' })); fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}
const confirmDelete = async (res: [number, unknown] | Error) => {
  mockApi(res); renderPage(); fireEvent.click(await screen.findByRole('button', { name: 'Delete' })); fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
}

beforeEach(() => {
  authMocks.signInWithRedirect.mockResolvedValue(undefined); authMocks.signOut.mockResolvedValue(undefined)
  mockSession(); fetchMock.mockResolvedValue(jsonRes(200, apiParks)); vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

test('renders Parks heading and loading status while fetching parks', () => {
  fetchMock.mockReturnValue(new Promise(() => {})); renderPage()
  expect(screen.getByRole('main')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'Parks' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading parks…')
})
test('fetches /api/parks with Bearer token and renders parks', async () => {
  renderPage()
  expect(await screen.findByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks', { headers: { Authorization: 'Bearer test-token' } })
})
test('shows empty message when no parks are returned', async () => {
  fetchMock.mockResolvedValue(jsonRes(200, [])); renderPage()
  expect(await screen.findByText('No parks yet.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
test('shows session-expired alert with Sign in again when token is missing', async () => {
  mockSession(null); renderPage()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Your session has expired. Please sign in again.')
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign in again' }))
  expect(authMocks.signInWithRedirect).toHaveBeenCalledWith({ options: { prompt: 'LOGIN' } }); expect(fetchMock).not.toHaveBeenCalled()
})
test('shows session-expired alert on 401 when loading parks', async () => {
  fetchMock.mockResolvedValue(jsonRes(401, {})); renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.')
})
test('shows forbidden alert with Sign out on 403 when loading parks', async () => {
  fetchMock.mockResolvedValue(jsonRes(403, {})); renderPage()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('You do not have access to Hikers')
  fireEvent.click(within(alert).getByRole('button', { name: 'Sign out' })); expect(authMocks.signOut).toHaveBeenCalledTimes(1)
})
test('shows error alert on 500 and retries when clicking Retry', async () => {
  fetchMock.mockResolvedValueOnce(jsonRes(500, {})).mockResolvedValueOnce(jsonRes(200, apiParks)); renderPage()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Could not load parks. Please try again.')
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument(); expect(fetchMock).toHaveBeenCalledTimes(2)
})
test('shows error alert when fetching parks rejects', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch')); renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load parks. Please try again.')
})
test('opens create form on Add park and closes on Cancel', async () => {
  renderPage(); fireEvent.click(await screen.findByRole('button', { name: 'Add park' }))
  expect(screen.getByRole('heading', { name: 'Add park' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('heading', { name: 'Add park' })).not.toBeInTheDocument()
})
test('creates a park via POST /api/parks and appends it', async () => {
  mockApi([201, { id: 'forillon', name: 'Forillon' }]); renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Add park' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Forillon' } }); fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Forillon' })).toBeInTheDocument(); expect(screen.queryByRole('heading', { name: 'Add park' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks', { method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Forillon' }) })
})
test('edits a park via PUT /api/parks/{id} and updates the row', async () => {
  mockApi([200, { id: 'bic', name: 'Bic National Park' }]); renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Bic National Park' } }); fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Bic National Park' })).toBeInTheDocument(); expect(screen.queryByRole('cell', { name: 'Parc national du Bic' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks/bic', { method: 'PUT', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Bic National Park' }) })
})
test('shows inline field errors and keeps form open on 400 when saving', async () => {
  await submitEdit([400, { error: 'Invalid park', issues: [{ path: 'name', message: 'Name is too long' }] }])
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid park')
  expect(screen.getByText('Name is too long')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
})
test('shows conflict alert and keeps form open on 409 when saving', async () => {
  await submitEdit([409, { error: 'A park with this name already exists' }])
  expect(await screen.findByRole('alert')).toHaveTextContent('A park with this name already exists'); expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
})
test('transitions to session-expired alert on 401 when saving', async () => {
  await submitEdit([401, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.'); expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
})
test('transitions to forbidden alert on 403 when saving', async () => {
  await submitEdit([403, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to Hikers'); expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
})
test('shows generic error alert on 500 when saving', async () => {
  await submitEdit([500, {}]); expect(await screen.findByRole('alert')).toHaveTextContent('Could not save park. Please try again.')
})
test('shows generic error alert when saving park rejects', async () => {
  await submitEdit(new Error('network error')); expect(await screen.findByRole('alert')).toHaveTextContent('Could not save park. Please try again.')
})
test('opens confirmation dialog with park name on Delete without sending DELETE', async () => {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm deletion' })
  expect(dialog).toHaveTextContent('Delete "Parc national du Bic"?')
  expect(within(dialog).getByRole('button', { name: 'Confirm delete' })).toHaveAttribute('type', 'button')
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button')
  expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('closes confirmation dialog on Cancel without sending DELETE', async () => {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('deletes park via DELETE /api/parks/{id} on Confirm delete and removes it on 204', async () => {
  await confirmDelete([204, {}])
  await waitFor(() => expect(screen.queryByRole('cell', { name: 'Parc national du Bic' })).not.toBeInTheDocument())
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks/bic', { method: 'DELETE', headers: { Authorization: 'Bearer test-token' } })
})
test('disables confirmation dialog buttons while delete is in progress', async () => {
  fetchMock.mockImplementation((_u: string, init?: RequestInit) => init?.method ? new Promise(() => {}) : Promise.resolve(jsonRes(200, apiParks)))
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
})
test('closes edit form when deleting the park being edited', async () => {
  mockApi([204, {}]); renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument())
})
test('keeps park and shows conflict alert on 409 when deleting', async () => {
  await confirmDelete([409, { error: 'Park still has trails' }])
  expect(await screen.findByRole('alert')).toHaveTextContent('Park still has trails')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
})
test('shows fallback conflict message on 409 without error field', async () => {
  await confirmDelete([409, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot delete a park that still has trails')
})
test('keeps park and shows error alert on 500 when deleting', async () => {
  await confirmDelete([500, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete park. Please try again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
})
test('keeps park and shows error alert on rejected fetch when deleting', async () => {
  await confirmDelete(new Error('network error'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete park. Please try again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Parc national du Bic' })).toBeInTheDocument()
})
test('transitions to session-expired alert when token is missing on delete', async () => {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  mockSession(null)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('transitions to session-expired alert on 401 when deleting', async () => {
  await confirmDelete([401, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
})
test('transitions to forbidden alert on 403 when deleting', async () => {
  await confirmDelete([403, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to Hikers')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
})
test('clears delete error alert when clicking Delete', async () => {
  await confirmDelete([500, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete park. Please try again.')
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
test('clears delete error alert when clicking Add park', async () => {
  await confirmDelete([500, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete park. Please try again.')
  fireEvent.click(screen.getByRole('button', { name: 'Add park' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
test('clears delete error alert when clicking Edit', async () => {
  await confirmDelete([500, {}])
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete park. Please try again.')
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
