import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App.tsx'
import { trails } from './data/trails.ts'

test('renders the Hikers heading', () => {
  render(<App />)

  expect(screen.getByRole('heading', { name: 'Hikers' })).toBeInTheDocument()
})

test('renders every trail from the static data in the table', () => {
  const { container } = render(<App />)

  const table = within(container).getByRole('table')
  for (const trail of trails) {
    expect(
      within(table).getByRole('cell', { name: trail.name }),
    ).toBeInTheDocument()
  }
})
