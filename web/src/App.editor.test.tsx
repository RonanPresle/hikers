import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({ initAuth: vi.fn(), fetchAuthSession: vi.fn(), signInWithRedirect: vi.fn(), signOut: vi.fn() }))
vi.mock('./auth/config.ts', () => ({ initAuth: authMocks.initAuth }))
vi.mock('aws-amplify/auth', () => authMocks)

import App from './App.tsx'
import type { Park } from './types/park.ts'
import type { Trail } from './types/trail.ts'

const apiParks: Park[] = [{ id: 'mont-royal', name: 'Parc du Mont-Royal' }, { id: 'bic', name: 'Parc national du Bic' }]
const apiTrails: Trail[] = [{ id: 'trail-1', name: 'Mont Royal Loop', parkId: 'mont-royal', parkName: 'Parc du Mont-Royal', lengthKm: 5.2, elevationGainM: 180 }]
const fetchMock = vi.fn()
const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const mockSession = (groups: string[]) => authMocks.fetchAuthSession.mockResolvedValue({
  tokens: { accessToken: { toString: () => 'test-token', payload: { 'cognito:groups': groups } }, idToken: { payload: { email: 'editor@example.com' } } },
})
const mockApi = (opts?: { trails?: Trail[]; save?: [number, unknown]; del?: number | Error }) =>
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE' && opts?.del !== undefined)
      return opts.del instanceof Error ? Promise.reject(opts.del) : Promise.resolve({ ok: opts.del >= 200 && opts.del < 300, status: opts.del })
    return Promise.resolve(init?.method !== 'GET' && opts?.save ? jsonRes(...opts.save) : url === '/api/parks' ? jsonRes(200, apiParks) : jsonRes(200, opts?.trails ?? apiTrails))
  })
const set = (label: string, value: string) =>
  fireEvent.change(within(screen.getByRole('button', { name: 'Save' }).closest('form')!).getByLabelText(label), { target: { value } })
const submitEdit = async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}
const confirmDelete = async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
}

beforeEach(() => {
  authMocks.initAuth.mockResolvedValue({}); authMocks.signInWithRedirect.mockResolvedValue(undefined); authMocks.signOut.mockResolvedValue(undefined)
  mockSession(['hikers-editor']); mockApi(); vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

test('shows Add trail and Edit buttons and fetches /api/parks for hikers-editor', async () => {
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Add trail' })).toHaveAttribute('type', 'button')
  expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/parks', { method: 'GET', headers: { Authorization: 'Bearer test-token' } }))
})
test('hides Add trail and Edit buttons and skips /api/parks for hikers-viewer', async () => {
  mockSession(['hikers-viewer']); render(<App />)
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add trail' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith('/api/parks', expect.anything())
})
test('shows Add trail button on empty catalogue for hikers-editor', async () => {
  mockApi({ trails: [] }); render(<App />)
  expect(await screen.findByText('No trails yet.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add trail' })).toBeInTheDocument()
})
test('creates a trail via POST /api/trails and appends it to the list', async () => {
  mockApi({ save: [201, { id: 'trail-2', name: 'Le Pic-Champlain', parkId: 'bic', parkName: 'Parc national du Bic', lengthKm: 6, elevationGainM: null }] })
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Add trail' }))
  set('Name', 'Le Pic-Champlain'); set('Park', 'bic'); set('Length (km)', '6')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Le Pic-Champlain' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Add trail' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/trails', {
    method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Le Pic-Champlain', parkId: 'bic', lengthKm: 6, elevationGainM: null }),
  })
})
test('edits a trail via PUT /api/trails/{id} and updates the row', async () => {
  mockApi({ save: [200, { ...apiTrails[0], name: 'Mont Royal Summit' }] })
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  set('Name', 'Mont Royal Summit')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('cell', { name: 'Mont Royal Summit' })).toBeInTheDocument()
  expect(screen.queryByRole('cell', { name: 'Mont Royal Loop' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/trails/trail-1', {
    method: 'PUT', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Mont Royal Summit', parkId: 'mont-royal', lengthKm: 5.2, elevationGainM: 180 }),
  })
})
test('shows inline field errors and keeps form open on 400 response', async () => {
  mockApi({ save: [400, { error: 'Invalid trail', issues: [{ path: 'name', message: 'Name is too long' }] }] })
  await submitEdit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid trail')
  expect(screen.getByText('Name is too long')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
})
test('shows conflict message in alert and keeps form open on 409 response', async () => {
  mockApi({ save: [409, { error: 'A trail with this name already exists in this park' }] })
  await submitEdit()
  expect(await screen.findByRole('alert')).toHaveTextContent('A trail with this name already exists in this park')
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
})
test('transitions to session-expired alert on 401 when saving', async () => {
  mockApi({ save: [401, {}] })
  await submitEdit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
})
test('shows Delete button for hikers-editor', async () => {
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Delete' })).toHaveAttribute('type', 'button')
})
test('hides Delete button for hikers-viewer', async () => {
  mockSession(['hikers-viewer']); render(<App />)
  expect(await screen.findByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
})
test('opens confirmation dialog with trail name on Delete without sending DELETE', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm deletion' })
  expect(dialog).toHaveTextContent('Delete "Mont Royal Loop"?')
  expect(within(dialog).getByRole('button', { name: 'Confirm delete' })).toHaveAttribute('type', 'button')
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button')
  expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('closes confirmation dialog on Cancel without sending DELETE', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }))
})
test('deletes trail via DELETE /api/trails/{id} on Confirm delete and removes it on 204', async () => {
  mockApi({ del: 204 }); await confirmDelete()
  await waitFor(() => expect(screen.queryByRole('cell', { name: 'Mont Royal Loop' })).not.toBeInTheDocument())
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/trails/trail-1', { method: 'DELETE', headers: { Authorization: 'Bearer test-token' } })
})
test('keeps trail and shows error alert on 500 when deleting', async () => {
  mockApi({ del: 500 }); await confirmDelete()
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete trail. Please try again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
})
test('keeps trail and shows error alert on rejected fetch when deleting', async () => {
  mockApi({ del: new Error('network error') }); await confirmDelete()
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete trail. Please try again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
})
test('transitions to session-expired alert on 401 when deleting', async () => {
  mockApi({ del: 401 }); await confirmDelete()
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please sign in again.')
  expect(screen.queryByRole('dialog', { name: 'Confirm deletion' })).not.toBeInTheDocument()
})
test('closes edit form when deleting the trail being edited', async () => {
  mockApi({ del: 204 }); render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument())
})
test('clears delete error alert when starting another action', async () => {
  mockApi({ del: 500 }); await confirmDelete()
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete trail. Please try again.')
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
test('hides trail edit actions and keeps trails visible when a save reports not an editor', async () => {
  mockApi({ save: [403, {}] }); await submitEdit()
  expect(await screen.findByText('You can no longer edit Hikers.')).toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'Mont Royal Loop' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add trail' })).not.toBeInTheDocument()
})
