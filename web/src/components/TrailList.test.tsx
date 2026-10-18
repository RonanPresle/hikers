import { render, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Trail } from '../types/trail.ts'
import TrailList from './TrailList.tsx'

const fixtureTrails: readonly Trail[] = [
  { name: 'Le Malard', lengthKm: 17.6, elevationGainM: null },
  { name: 'La Roche', lengthKm: 5.4, elevationGainM: 340 },
  { name: 'Belvédère des Chutes-Croche', lengthKm: 0.72, elevationGainM: 25 },
]

function renderBodyRows(trails: readonly Trail[]) {
  const { container } = render(<TrailList trails={trails} />)
  const [, body] = within(container).getAllByRole('rowgroup')
  return within(body).getAllByRole('row') as HTMLTableRowElement[]
}

test('names the table "Trails"', () => {
  const { container } = render(<TrailList trails={fixtureTrails} />)

  expect(
    within(container).getByRole('table', { name: 'Trails' }),
  ).toBeInTheDocument()
})

test('renders one row per trail', () => {
  expect(renderBodyRows(fixtureTrails)).toHaveLength(fixtureTrails.length)
})

test('sorts trails alphabetically by name, accent and apostrophe aware', () => {
  const unsorted: readonly Trail[] = [
    { name: 'Le Malard', lengthKm: 17.6, elevationGainM: null },
    { name: "L'Ours", lengthKm: 17.1, elevationGainM: null },
    { name: 'La Roche', lengthKm: 5.4, elevationGainM: 340 },
    { name: 'Belvédère des Chutes-Croche', lengthKm: 0.72, elevationGainM: 25 },
    { name: 'Bois', lengthKm: 1, elevationGainM: 1 },
  ]

  const names = renderBodyRows(unsorted).map((row) => row.cells[0].textContent)
  expect(names).toEqual([
    'Belvédère des Chutes-Croche',
    'Bois',
    "L'Ours",
    'La Roche',
    'Le Malard',
  ])
})

test('shows the length in km', () => {
  const [row] = renderBodyRows([
    { name: 'Belvédère des Chutes-Croche', lengthKm: 0.72, elevationGainM: 25 },
  ])

  expect(row.cells[1]).toHaveTextContent('0.72 km')
})

test('shows the elevation gain in m', () => {
  const [row] = renderBodyRows([
    { name: 'La Roche', lengthKm: 5.4, elevationGainM: 340 },
  ])

  expect(row.cells[2]).toHaveTextContent('340 m')
})

test('leaves the elevation gain cell empty when unknown', () => {
  const [row] = renderBodyRows([
    { name: 'Le Malard', lengthKm: 17.6, elevationGainM: null },
  ])

  expect(row.cells[2]).toBeEmptyDOMElement()
})
