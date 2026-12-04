export const PARK_PK = 'PARK'
export const TRAIL_PK = 'TRAIL'
export const UNIQUE_TRAIL_PK = 'UNIQUE#TRAIL'
export const idSk = (id: string): string => `ID#${id}`
export const normalizeTrailName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export const uniqueTrailSk = (parkId: string, name: string): string =>
  `${parkId}#${normalizeTrailName(name)}`
