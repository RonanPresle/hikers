export const PARK_PK = 'PARK'
export const TRAIL_PK = 'TRAIL'
export const UNIQUE_TRAIL_PK = 'UNIQUE#TRAIL'
export const idSk = (id: string): string => `ID#${id}`
export const normalizeTrailName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export const uniqueTrailSk = (parkId: string, name: string): string =>
  `${parkId}#${normalizeTrailName(name)}`

export class TrailNotFoundError extends Error {
  constructor(message = 'Trail not found') {
    super(message)
    this.name = 'TrailNotFoundError'
  }
}

export class ParkNotFoundError extends Error {
  constructor(message = 'Park not found') {
    super(message)
    this.name = 'ParkNotFoundError'
  }
}

export class TrailConflictError extends Error {
  constructor(message = 'Trail already exists') {
    super(message)
    this.name = 'TrailConflictError'
  }
}

export const getTableName = (env: NodeJS.ProcessEnv = process.env): string => {
  const tableName = env.TABLE_NAME?.trim()
  if (!tableName) {
    throw new Error('TABLE_NAME environment variable is required')
  }
  return tableName
}
