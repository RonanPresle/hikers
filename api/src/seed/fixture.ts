import type { ParkInput } from '../validation/park.ts'
import type { TrailInput } from '../validation/trail.ts'

// The seed dataset: a few Quebec parks and trails with fixed ids, so loading it again targets the same
// items. Parks and trails carry the same fields the API accepts (validation/), plus the id.
export type SeedPark = ParkInput & { id: string }
export type SeedTrail = TrailInput & { id: string }

/** Stamped on every seeded item as `updatedAt` (and `createdAt` when the item is new), so a rerun writes the same values. */
export const SEEDED_AT = '2026-01-01T00:00:00.000Z'

const MONT_TREMBLANT = '5b3f5a52-6a0e-4d0e-9c43-0d2a6f1a0001'
const JACQUES_CARTIER = '5b3f5a52-6a0e-4d0e-9c43-0d2a6f1a0002'
const GASPESIE = '5b3f5a52-6a0e-4d0e-9c43-0d2a6f1a0003'

export const SEED_PARKS: readonly SeedPark[] = [
  { id: MONT_TREMBLANT, name: 'Parc national du Mont-Tremblant' },
  { id: JACQUES_CARTIER, name: 'Parc national de la Jacques-Cartier' },
  { id: GASPESIE, name: 'Parc national de la Gaspésie' },
]

export const SEED_TRAILS: readonly SeedTrail[] = [
  { id: '7c1d2e90-3b4a-4f6d-8a10-5e9b3c2d0001', parkId: MONT_TREMBLANT, name: 'Le Centenaire', lengthKm: 8.5, elevationGainM: 340 },
  { id: '7c1d2e90-3b4a-4f6d-8a10-5e9b3c2d0002', parkId: MONT_TREMBLANT, name: 'La Roche', lengthKm: 7.2, elevationGainM: 260 },
  { id: '7c1d2e90-3b4a-4f6d-8a10-5e9b3c2d0003', parkId: JACQUES_CARTIER, name: 'Les Loups', lengthKm: 6.9, elevationGainM: 420 },
  { id: '7c1d2e90-3b4a-4f6d-8a10-5e9b3c2d0004', parkId: JACQUES_CARTIER, name: 'La Désert', lengthKm: 3.4, elevationGainM: null },
  { id: '7c1d2e90-3b4a-4f6d-8a10-5e9b3c2d0005', parkId: GASPESIE, name: 'Mont Albert', lengthKm: 17, elevationGainM: 770 },
]
