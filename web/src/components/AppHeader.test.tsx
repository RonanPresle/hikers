import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import AppHeader from './AppHeader.tsx'

const renderHeader = ({ email = 'hiker@example.com', canEdit = true, onSignOut = vi.fn(), path = '/' } = {}) => {
  render(<MemoryRouter initialEntries={[path]}><AppHeader email={email} canEdit={canEdit} onSignOut={onSignOut} /></MemoryRouter>)
  return { onSignOut, banner: screen.getByRole('banner') }
}

test('links the brand to the Catalogue home', () => {
  const { banner } = renderHeader()
  expect(within(banner).getByRole('link', { name: 'Hikers' })).toHaveAttribute('href', '/')
})

test('shows Catalogue as the active main nav entry', () => {
  renderHeader()
  const nav = screen.getByRole('navigation', { name: 'Principale' })
  expect(within(nav).getByRole('link', { name: 'Catalogue' })).toHaveAttribute('aria-current', 'page')
  expect(within(nav).getByRole('link', { name: 'Randonneurs' })).not.toHaveAttribute('aria-current')
})

test('links Randonneurs before Catalogue, and shows it active on its page', () => {
  renderHeader({ path: '/randonneurs' })
  const nav = screen.getByRole('navigation', { name: 'Principale' })
  expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Randonneurs', 'Catalogue'])
  expect(within(nav).getByRole('link', { name: 'Randonneurs' })).toHaveAttribute('href', '/randonneurs')
  expect(within(nav).getByRole('link', { name: 'Randonneurs' })).toHaveAttribute('aria-current', 'page')
  expect(within(nav).getByRole('link', { name: 'Catalogue' })).not.toHaveAttribute('aria-current')
})

test('shows the uppercased initial of the email on the sign-out button', () => {
  renderHeader({ email: 'hiker@example.com' })
  const button = screen.getByRole('button', { name: 'hiker@example.com · Se déconnecter' })
  expect(button).toHaveTextContent(/^H$/)
  expect(button).toHaveAttribute('title', 'hiker@example.com · Se déconnecter')
})

test('marks a Viewer as read-only on the sign-out button', () => {
  renderHeader({ email: 'viewer@example.com', canEdit: false })
  expect(screen.getByRole('button', { name: 'viewer@example.com (lecture seule) · Se déconnecter' })).toHaveAttribute('title', 'viewer@example.com (lecture seule) · Se déconnecter')
})

test('falls back to the user icon when the email is empty', () => {
  renderHeader({ email: '' })
  const button = screen.getByRole('button', { name: 'Se déconnecter' })
  expect(button).toHaveTextContent('')
  expect(button.querySelector('svg')).toBeInTheDocument()
})

test('signs out from the initial button', () => {
  const { onSignOut } = renderHeader()
  fireEvent.click(screen.getByRole('button', { name: /Se déconnecter/ }))
  expect(onSignOut).toHaveBeenCalledTimes(1)
})

test('shows the read-only badge to a Viewer', () => {
  renderHeader({ canEdit: false })
  expect(screen.getByText('Lecture seule')).toHaveAttribute('title', 'Accès en lecture seule : tu peux tout consulter, mais rien modifier.')
})

test('hides the read-only badge from an Editor', () => {
  renderHeader({ canEdit: true })
  expect(screen.queryByText('Lecture seule')).not.toBeInTheDocument()
})
