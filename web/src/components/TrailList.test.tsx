import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Trail } from '../types/trail.ts'
import TrailList from './TrailList.tsx'

const fixtureTrails: readonly Trail[] = [
  { name: 'Le Malard', lengthKm: 17.6, elevationGainM: null },
  { name: 'La Roche', lengthKm: 5.4, elevationGainM: 340 },
  { name: 'Belvédère des Chutes-Croche', lengthKm: 0.72, elevationGainM: 25 },
]

function bodyRows() {
  return screen.getAllByRole('row').slice(1)
}

test('renders one row per trail', () => {
  render(<TrailList trails={fixtureTrails} />)

  expect(bodyRows()).toHaveLength(fixtureTrails.length)
})
