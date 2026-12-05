import { fireEvent, render, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import ParkList from './ParkList.tsx'

const fixtureParks: readonly Park[] = [
  { id: 'forillon', name: 'Forillon' },
  { id: 'etang', name: 'Étang-des-Caps' },
  { id: 'bic', name: 'Bic' },
]

test('renders Parks table with Name column and one row per park', () => {
  const { container } = render(<ParkList parks={fixtureParks} />)
  expect(within(container).getByRole('table', { name: 'Parks' })).toBeInTheDocument()
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name'])
  const [, body] = within(container).getAllByRole('rowgroup')
  expect(within(body).getAllByRole('row')).toHaveLength(fixtureParks.length)
})
test('sorts parks alphabetically in fr-CA locale', () => {
  const { container } = render(<ParkList parks={fixtureParks} />)
  const [, body] = within(container).getAllByRole('rowgroup')
  const names = (within(body).getAllByRole('row') as HTMLTableRowElement[]).map((r) => r.cells[0].textContent)
  expect(names).toEqual(['Bic', 'Étang-des-Caps', 'Forillon'])
})
test('renders Actions column with Edit button calling onEdit', () => {
  const onEdit = vi.fn()
  const { container } = render(<ParkList parks={[fixtureParks[2]]} onEdit={onEdit} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Actions'])
  const editButton = within(container).getByRole('button', { name: 'Edit' })
  expect(editButton).toHaveAttribute('type', 'button')
  fireEvent.click(editButton)
  expect(onEdit).toHaveBeenCalledWith(fixtureParks[2])
})
test('renders Actions column with Delete button calling onDelete', () => {
  const onDelete = vi.fn()
  const { container } = render(<ParkList parks={[fixtureParks[2]]} onDelete={onDelete} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Actions'])
  const deleteButton = within(container).getByRole('button', { name: 'Delete' })
  expect(deleteButton).toHaveAttribute('type', 'button')
  fireEvent.click(deleteButton)
  expect(onDelete).toHaveBeenCalledWith(fixtureParks[2])
})
