import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import TrailForm from './TrailForm.tsx'

const parks: readonly Park[] = [
  { id: 'forillon', name: 'Forillon' },
  { id: 'etang', name: 'Étang-des-Caps' },
  { id: 'bic', name: 'Bic' },
]

test('renders Add trail heading and labeled fields in a noValidate form', () => {
  const { container } = render(
    <TrailForm parks={parks} onSubmit={vi.fn().mockResolvedValue(null)} onCancel={vi.fn()} />,
  )

  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('heading', { name: 'Add trail' })).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Park').tagName).toBe('SELECT')
  expect(screen.getByLabelText('Length (km)')).toHaveAttribute('type', 'number')
  expect(screen.getByLabelText('Length (km)')).toHaveAttribute('step', 'any')
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveAttribute('type', 'number')
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveAttribute('step', 'any')
})

test('lists Select a park followed by parks sorted in fr-CA locale', () => {
  render(<TrailForm parks={parks} onSubmit={vi.fn().mockResolvedValue(null)} onCancel={vi.fn()} />)

  const select = screen.getByLabelText('Park') as HTMLSelectElement
  expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
    ['', 'Select a park'],
    ['bic', 'Bic'],
    ['etang', 'Étang-des-Caps'],
    ['forillon', 'Forillon'],
  ])
})
