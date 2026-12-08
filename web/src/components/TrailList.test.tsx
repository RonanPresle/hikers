import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Trail } from '../types/trail.ts'
import TrailList, { ParkFilter } from './TrailList.tsx'

const fixtureTrails: readonly Trail[] = [
  { id: 'trail-1', name: 'Le Malard', parkId: 'mont-tremblant', parkName: 'Parc national du Mont-Tremblant', lengthKm: 17.6, elevationGainM: null },
  { id: 'trail-2', name: 'La Roche', parkId: 'mont-tremblant', parkName: 'Parc national du Mont-Tremblant', lengthKm: 5.4, elevationGainM: 340 },
  { id: 'trail-3', name: 'Belvédère des Chutes-Croche', parkId: 'jacques-cartier', parkName: 'Parc national de la Jacques-Cartier', lengthKm: 0.72, elevationGainM: 25 },
]

function renderBodyRows(trails: readonly Trail[]) {
  const { container } = render(<TrailList trails={trails} parkId="" />)
  const [, body] = within(container).getAllByRole('rowgroup')
  return within(body).getAllByRole('row') as HTMLTableRowElement[]
}

test('names the table "Sentiers"', () => {
  const { container } = render(<TrailList trails={fixtureTrails} parkId="" />)

  expect(
    within(container).getByRole('table', { name: 'Sentiers' }),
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

test('shows the length in km to one decimal, with a French decimal comma', () => {
  const [row] = renderBodyRows([fixtureTrails[2]])

  expect(row.cells[2]).toHaveTextContent('0,7 km')
})

test('shows the elevation gain in whole m', () => {
  const [row] = renderBodyRows([{ ...fixtureTrails[1], elevationGainM: 340.4 }])

  expect(row.cells[3]).toHaveTextContent('340 m')
})

test('leaves the elevation gain cell empty when unknown', () => {
  const [row] = renderBodyRows([fixtureTrails[0]])

  expect(row.cells[3]).toBeEmptyDOMElement()
})

test('shows the park name in the Parc column between Nom and Longueur', () => {
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} parkId="" />)

  const headers = within(container)
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
  expect(headers).toEqual(['Nom', 'Parc', 'Longueur', 'Dénivelé'])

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

test('offers "Tous les parcs" and the parks that have trails, sorted in fr-CA locale', () => {
  render(
    <ParkFilter
      trails={[
        { id: 't1', name: 'A', parkId: 'forillon', parkName: 'Forillon', lengthKm: 5, elevationGainM: 100 },
        { id: 't2', name: 'B', parkId: 'etang', parkName: 'Étang-des-Caps', lengthKm: 3, elevationGainM: null },
        { id: 't3', name: 'C', parkId: 'forillon', parkName: 'Forillon', lengthKm: 8, elevationGainM: 200 },
        { id: 't4', name: 'D', parkId: 'bic', parkName: 'Bic', lengthKm: 4, elevationGainM: 50 },
      ]}
      value=""
      onChange={() => {}}
    />,
  )

  const select = screen.getByLabelText('Parc')
  expect(select).toHaveAttribute('id', 'park-filter')
  expect(select).toHaveValue('')
  expect(within(select).getAllByRole('option').map((o) => [o.getAttribute('value'), o.textContent])).toEqual([
    ['', 'Tous les parcs'],
    ['bic', 'Bic'],
    ['etang', 'Étang-des-Caps'],
    ['forillon', 'Forillon'],
  ])
})

test('reports the chosen park', () => {
  const onChange = vi.fn()
  render(<ParkFilter trails={fixtureTrails} value="" onChange={onChange} />)
  fireEvent.change(screen.getByLabelText('Parc'), { target: { value: 'mont-tremblant' } })

  expect(onChange).toHaveBeenCalledWith('mont-tremblant')
})

test('shows "Tous les parcs" when the chosen park no longer has trails', () => {
  render(<ParkFilter trails={[fixtureTrails[2]]} value="mont-tremblant" onChange={() => {}} />)

  expect(screen.getByLabelText('Parc')).toHaveValue('')
})

function bodyRowNames(container: HTMLElement) {
  const [, body] = within(container).getAllByRole('rowgroup')
  return (within(body).getAllByRole('row') as HTMLTableRowElement[]).map((r) => r.cells[0].textContent)
}

test('lists only the trails of the chosen park', () => {
  const { container } = render(<TrailList trails={fixtureTrails} parkId="mont-tremblant" />)

  expect(bodyRowNames(container)).toEqual(['La Roche', 'Le Malard'])
})

test('lists every trail when the chosen park no longer has trails', () => {
  const { container } = render(<TrailList trails={[fixtureTrails[2]]} parkId="mont-tremblant" />)

  expect(bodyRowNames(container)).toEqual(['Belvédère des Chutes-Croche'])
})

test('renders Actions column with Modifier buttons calling onEdit when provided', () => {
  const onEdit = vi.fn()
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} parkId="" onEdit={onEdit} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Nom', 'Parc', 'Longueur', 'Dénivelé', 'Actions'])
  const editButton = within(container).getByRole('button', { name: 'Modifier' })
  expect(editButton).toHaveAttribute('type', 'button')
  fireEvent.click(editButton)
  expect(onEdit).toHaveBeenCalledWith(fixtureTrails[1])
})

test('renders Actions column with Supprimer buttons calling onDelete when provided', () => {
  const onDelete = vi.fn()
  const { container } = render(<TrailList trails={[fixtureTrails[1]]} parkId="" onDelete={onDelete} />)
  expect(within(container).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Nom', 'Parc', 'Longueur', 'Dénivelé', 'Actions'])
  const deleteButton = within(container).getByRole('button', { name: 'Supprimer' })
  expect(deleteButton).toHaveAttribute('type', 'button')
  fireEvent.click(deleteButton)
  expect(onDelete).toHaveBeenCalledWith(fixtureTrails[1])
})
