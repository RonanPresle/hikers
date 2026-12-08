import { fireEvent, render, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import type { Trail } from '../types/trail.ts'
import ParkList from './ParkList.tsx'

const fixtureParks: readonly Park[] = [
  { id: 'forillon', name: 'Forillon' },
  { id: 'etang', name: 'Étang-des-Caps' },
  { id: 'bic', name: 'Bic' },
]
const trail = (id: string, parkId: string): Trail => ({ id, name: id, parkId, parkName: parkId, lengthKm: 1, elevationGainM: null })
const fixtureTrails: readonly Trail[] = [trail('t1', 'forillon'), trail('t2', 'bic'), trail('t3', 'forillon')]

test('renders the Parcs table with Nom and Sentiers columns and one row per park', () => {
  const { container } = render(<ParkList parks={fixtureParks} trails={fixtureTrails} />)
  expect(within(container).getByRole('table', { name: 'Parcs' })).toBeInTheDocument()
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Nom', 'Sentiers'])
  const [, body] = within(container).getAllByRole('rowgroup')
  expect(within(body).getAllByRole('row')).toHaveLength(fixtureParks.length)
})
test('sorts parks alphabetically in fr-CA locale', () => {
  const { container } = render(<ParkList parks={fixtureParks} trails={fixtureTrails} />)
  const [, body] = within(container).getAllByRole('rowgroup')
  const names = (within(body).getAllByRole('row') as HTMLTableRowElement[]).map((r) => r.cells[0].textContent)
  expect(names).toEqual(['Bic', 'Étang-des-Caps', 'Forillon'])
})
test('counts the trails of each park, zero included', () => {
  const { container } = render(<ParkList parks={fixtureParks} trails={fixtureTrails} />)
  const [, body] = within(container).getAllByRole('rowgroup')
  const counts = within(body).getAllByRole('row').map((r) => within(r).getAllByRole('cell').slice(0, 2).map((c) => c.textContent))
  expect(counts).toEqual([['Bic', '1'], ['Étang-des-Caps', '0'], ['Forillon', '2']])
})
test('renders Actions column with Modifier button calling onEdit', () => {
  const onEdit = vi.fn()
  const { container } = render(<ParkList parks={[fixtureParks[2]]} trails={fixtureTrails} onEdit={onEdit} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Nom', 'Sentiers', 'Actions'])
  const editButton = within(container).getByRole('button', { name: 'Modifier' })
  expect(editButton).toHaveAttribute('type', 'button')
  fireEvent.click(editButton)
  expect(onEdit).toHaveBeenCalledWith(fixtureParks[2])
})
test('renders Actions column with Supprimer button calling onDelete', () => {
  const onDelete = vi.fn()
  const { container } = render(<ParkList parks={[fixtureParks[2]]} trails={fixtureTrails} onDelete={onDelete} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Nom', 'Sentiers', 'Actions'])
  const deleteButton = within(container).getByRole('button', { name: 'Supprimer' })
  expect(deleteButton).toHaveAttribute('type', 'button')
  fireEvent.click(deleteButton)
  expect(onDelete).toHaveBeenCalledWith(fixtureParks[2])
})
