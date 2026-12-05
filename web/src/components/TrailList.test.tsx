import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Trail } from '../types/trail.ts'
import TrailList from './TrailList.tsx'

const fixtureTrails: readonly Trail[] = [
  { id: 'trail-1', name: 'Le Malard', parkId: 'mont-tremblant', parkName: 'Parc national du Mont-Tremblant', lengthKm: 17.6, elevationGainM: null },
  { id: 'trail-2', name: 'La Roche', parkId: 'mont-tremblant', parkName: 'Parc national du Mont-Tremblant', lengthKm: 5.4, elevationGainM: 340 },
  { id: 'trail-3', name: 'Belvédère des Chutes-Croche', parkId: 'jacques-cartier', parkName: 'Parc national de la Jacques-Cartier', lengthKm: 0.72, elevationGainM: 25 },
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
    { id: 't1', name: 'Le Malard', parkId: 'p1', parkName: 'Park A', lengthKm: 17.6, elevationGainM: null },
    { id: 't2', name: "L'Ours", parkId: 'p1', parkName: 'Park A', lengthKm: 17.1, elevationGainM: null },
    { id: 't3', name: 'La Roche', parkId: 'p1', parkName: 'Park A', lengthKm: 5.4, elevationGainM: 340 },
    { id: 't4', name: 'Belvédère des Chutes-Croche', parkId: 'p1', parkName: 'Park A', lengthKm: 0.72, elevationGainM: 25 },
    { id: 't5', name: 'Bois', parkId: 'p1', parkName: 'Park A', lengthKm: 1, elevationGainM: 1 },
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
  const [row] = renderBodyRows([fixtureTrails[2]])

  expect(row.cells[2]).toHaveTextContent('0.72 km')
})

test('shows the elevation gain in m', () => {
  const [row] = renderBodyRows([fixtureTrails[1]])

  expect(row.cells[3]).toHaveTextContent('340 m')
})

test('leaves the elevation gain cell empty when unknown', () => {
  const [row] = renderBodyRows([fixtureTrails[0]])

  expect(row.cells[3]).toBeEmptyDOMElement()
})

test('shows the park name in the Park column between Name and Length', () => {
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} />)

  const headers = within(container)
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
  expect(headers).toEqual(['Name', 'Park', 'Length', 'Elevation gain'])

  const [, body] = within(container).getAllByRole('rowgroup')
  const [row] = within(body).getAllByRole('row') as HTMLTableRowElement[]
  expect(row.cells[1]).toHaveTextContent('Parc national du Mont-Tremblant')
})

test('renders trails with duplicate names in different parks without key warnings', () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const rows = renderBodyRows([
      { id: 'trail-a', name: 'Sentier du Lac', parkId: 'park-a', parkName: 'Parc A', lengthKm: 3, elevationGainM: 50 },
      { id: 'trail-b', name: 'Sentier du Lac', parkId: 'park-b', parkName: 'Parc B', lengthKm: 4, elevationGainM: 80 },
    ])

    expect(rows).toHaveLength(2)
    expect(errorSpy).not.toHaveBeenCalled()
  } finally {
    errorSpy.mockRestore()
  }
})

test('renders a Park filter with "All parks" and unique parks sorted in fr-CA locale', () => {
  render(
    <TrailList
      trails={[
        { id: 't1', name: 'A', parkId: 'forillon', parkName: 'Forillon', lengthKm: 5, elevationGainM: 100 },
        { id: 't2', name: 'B', parkId: 'etang', parkName: 'Étang-des-Caps', lengthKm: 3, elevationGainM: null },
        { id: 't3', name: 'C', parkId: 'forillon', parkName: 'Forillon', lengthKm: 8, elevationGainM: 200 },
        { id: 't4', name: 'D', parkId: 'bic', parkName: 'Bic', lengthKm: 4, elevationGainM: 50 },
      ]}
    />,
  )

  const select = screen.getByLabelText('Park') as HTMLSelectElement
  expect(select).toHaveAttribute('id', 'park-filter')
  expect(select.value).toBe('')
  expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
    ['', 'All parks'],
    ['bic', 'Bic'],
    ['etang', 'Étang-des-Caps'],
    ['forillon', 'Forillon'],
  ])
})

function bodyRowNames(container: HTMLElement) {
  const [, body] = within(container).getAllByRole('rowgroup')
  return (within(body).getAllByRole('row') as HTMLTableRowElement[]).map((r) => r.cells[0].textContent)
}

test('filters trails to the selected park', () => {
  const { container } = render(<TrailList trails={fixtureTrails} />)
  fireEvent.change(screen.getByLabelText('Park'), { target: { value: 'mont-tremblant' } })

  expect(bodyRowNames(container)).toEqual(['La Roche', 'Le Malard'])
})

test('restores all trails when resetting the Park filter to "All parks"', () => {
  const { container } = render(<TrailList trails={fixtureTrails} />)
  const select = screen.getByLabelText('Park')
  fireEvent.change(select, { target: { value: 'mont-tremblant' } })
  fireEvent.change(select, { target: { value: '' } })

  expect(bodyRowNames(container)).toEqual(['Belvédère des Chutes-Croche', 'La Roche', 'Le Malard'])
})

test('falls back to all trails when the selected park is no longer present', () => {
  const { container, rerender } = render(<TrailList trails={fixtureTrails} />)
  const select = screen.getByLabelText('Park') as HTMLSelectElement
  fireEvent.change(select, { target: { value: 'mont-tremblant' } })
  rerender(<TrailList trails={[fixtureTrails[2]]} />)

  expect(select.value).toBe('')
  expect(bodyRowNames(container)).toEqual(['Belvédère des Chutes-Croche'])
})

test('renders Actions column with Edit buttons calling onEdit when provided', () => {
  const onEdit = vi.fn()
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} onEdit={onEdit} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Park', 'Length', 'Elevation gain', 'Actions'])
  const editButton = within(container).getByRole('button', { name: 'Edit' })
  expect(editButton).toHaveAttribute('type', 'button')
  fireEvent.click(editButton)
  expect(onEdit).toHaveBeenCalledWith(fixtureTrails[1])
})

test('renders Actions column with Delete buttons calling onDelete when provided', () => {
  const onDelete = vi.fn()
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} onDelete={onDelete} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Park', 'Length', 'Elevation gain', 'Actions'])
  const deleteButton = within(container).getByRole('button', { name: 'Delete' })
  expect(deleteButton).toHaveAttribute('type', 'button')
  fireEvent.click(deleteButton)
  expect(onDelete).toHaveBeenCalledWith(fixtureTrails[1])
})
