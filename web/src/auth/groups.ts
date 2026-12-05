export const HIKERS_EDITOR_GROUP = 'hikers-editor'

export const isEditor = (payload?: Record<string, unknown>): boolean => {
  const groups = payload?.['cognito:groups']
  return Array.isArray(groups)
    ? groups.includes(HIKERS_EDITOR_GROUP)
    : groups === HIKERS_EDITOR_GROUP
}
