import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import AppHeader from './AppHeader.tsx'

const renderHeader = ({ email = 'hiker@example.com', canEdit = true, onSignOut = vi.fn() } = {}) => {
  render(<MemoryRouter initialEntries={['/']}><AppHeader email={email} canEdit={canEdit} onSignOut={onSignOut} /></MemoryRouter>)
  return { onSignOut, banner: screen.getByRole('banner') }
}

test('links the brand to the Catalogue home', () => {
  const { banner } = renderHeader()
  expect(within(banner).getByRole('link', { name: 'Hikers' })).toHaveAttribute('href', '/')
})

test('shows Catalogue as the active main nav entry', () => {
  renderHeader()
  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect(within(nav).getByRole('link', { name: 'Catalogue' })).toHaveAttribute('aria-current', 'page')
})

test('shows the uppercased initial of the email on the sign-out button', () => {
  renderHeader({ email: 'hiker@example.com' })
  const button = screen.getByRole('button', { name: 'hiker@example.com · Sign out' })
  expect(button).toHaveTextContent(/^H$/)
  expect(button).toHaveAttribute('title', 'hiker@example.com · Sign out')
})

test('falls back to the user icon when the email is empty', () => {
  renderHeader({ email: '' })
  const button = screen.getByRole('button', { name: 'Sign out' })
  expect(button).toHaveTextContent('')
  expect(button.querySelector('svg')).toBeInTheDocument()
})

test('signs out from the initial button', () => {
  const { onSignOut } = renderHeader()
  fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
  expect(onSignOut).toHaveBeenCalledTimes(1)
})

test('shows the Read-only badge to a Viewer', () => {
  renderHeader({ canEdit: false })
  expect(screen.getByText('Read-only')).toHaveAttribute('title', 'You can browse everything but change nothing.')
})

test('hides the Read-only badge from an Editor', () => {
  renderHeader({ canEdit: true })
  expect(screen.queryByText('Read-only')).not.toBeInTheDocument()
})
