export const HIKERS_EDITOR_GROUP = 'hikers-editor'

export const isEditor = (payload?: Record<string, unknown>): boolean =>
  Boolean(payload?.['cognito:groups'])
