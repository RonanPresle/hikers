import { z } from 'zod'
import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

export type Ok<T> = { kind: 'ok'; value: T }
export type Failed = { kind: 'failed' }
/** Access changed mid-call and AuthGate has already been told: the caller just stops. */
export type Interrupted = { kind: 'interrupted' }
export type ListOutcome<T> = Ok<T[]> | Failed | Interrupted
export type Invalid = { kind: 'invalid'; message: string; fields: Record<string, string> }
export type Conflict = { kind: 'conflict'; message: string }
export type SaveOutcome<T> = Ok<T> | Invalid | Conflict | Failed | Interrupted
export type RemoveOutcome = { kind: 'ok' } | Failed | Interrupted
export type ParkRemoveOutcome = RemoveOutcome | Conflict

export type HikersApiDeps = {
  getAccessToken: () => Promise<string | undefined>
  onSessionExpired: () => void
  onNoAccess: () => void
  onNotEditor: () => void
  fetch?: typeof fetch
}

export type HikersApi = {
  parks: {
    list: () => Promise<ListOutcome<Park>>
    create: (input: ParkInput) => Promise<SaveOutcome<Park>>
    update: (id: string, input: ParkInput) => Promise<SaveOutcome<Park>>
    remove: (id: string) => Promise<ParkRemoveOutcome>
  }
  trails: {
    list: () => Promise<ListOutcome<Trail>>
    create: (input: TrailInput) => Promise<SaveOutcome<Trail>>
    update: (id: string, input: TrailInput) => Promise<SaveOutcome<Trail>>
    remove: (id: string) => Promise<RemoveOutcome>
  }
}

const INTERRUPTED: Interrupted = { kind: 'interrupted' }
const FAILED: Failed = { kind: 'failed' }

const parkSchema = z.object({ id: z.string(), name: z.string() }) satisfies z.ZodType<Park>
const trailSchema = z.object({
  id: z.string(), name: z.string(), parkId: z.string(), parkName: z.string(), lengthKm: z.number(), elevationGainM: z.number().nullable(),
}) satisfies z.ZodType<Trail>
// Error bodies only refine the message: anything malformed falls back to the defaults.
const errorBodySchema = z.object({
  error: z.string().optional().catch(undefined),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional().catch(undefined),
}).catch({})

const readError = async (res: Response) => {
  const body: unknown = await res.json().catch(() => undefined)
  return errorBodySchema.parse(body)
}
const removed = (res: Response): RemoveOutcome => (res.ok ? { kind: 'ok' } : FAILED)

const PARK_MESSAGES = { invalid: 'Invalid park', conflict: 'A park with this name already exists' }
const TRAIL_MESSAGES = { invalid: 'Invalid trail', conflict: 'A trail with this name already exists in this park' }

export function createHikersApi(deps: HikersApiDeps): HikersApi {
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init))

  const send = async (method: string, path: string, body?: unknown): Promise<Response | Interrupted | Failed> => {
    try {
      const token = await deps.getAccessToken()
      if (!token) { deps.onSessionExpired(); return INTERRUPTED }
      const auth = { Authorization: `Bearer ${token}` }
      const res = await doFetch(path, body === undefined
        ? { method, headers: auth }
        : { method, headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (res.status === 401) { deps.onSessionExpired(); return INTERRUPTED }
      if (res.status === 403) { (method === 'GET' ? deps.onNoAccess : deps.onNotEditor)(); return INTERRUPTED }
      return res
    } catch { return FAILED }
  }

  const readOk = async <T>(res: Response, schema: z.ZodType<T>): Promise<Ok<T> | Failed> => {
    try {
      const parsed = schema.safeParse(await res.json())
      return parsed.success ? { kind: 'ok', value: parsed.data } : FAILED
    } catch { return FAILED }
  }

  const list = async <T>(path: string, schema: z.ZodType<T>): Promise<ListOutcome<T>> => {
    const res = await send('GET', path)
    if ('kind' in res) return res
    return res.ok ? readOk(res, z.array(schema)) : FAILED
  }

  const save = async <T>(method: string, path: string, input: unknown, schema: z.ZodType<T>, messages: { invalid: string; conflict: string }): Promise<SaveOutcome<T>> => {
    const res = await send(method, path, input)
    if ('kind' in res) return res
    if (res.status === 400) {
      const { error, issues } = await readError(res)
      return { kind: 'invalid', message: error ?? messages.invalid, fields: Object.fromEntries((issues ?? []).map((i) => [i.path, i.message])) }
    }
    if (res.status === 409) return { kind: 'conflict', message: (await readError(res)).error ?? messages.conflict }
    return res.ok ? readOk(res, schema) : FAILED
  }

  return {
    parks: {
      list: () => list('/api/parks', parkSchema),
      create: (input) => save('POST', '/api/parks', input, parkSchema, PARK_MESSAGES),
      update: (id, input) => save('PUT', `/api/parks/${encodeURIComponent(id)}`, input, parkSchema, PARK_MESSAGES),
      remove: async (id) => {
        const res = await send('DELETE', `/api/parks/${encodeURIComponent(id)}`)
        if ('kind' in res) return res
        if (res.status === 409) return { kind: 'conflict', message: (await readError(res)).error ?? 'Cannot delete a park that still has trails' }
        return removed(res)
      },
    },
    trails: {
      list: () => list('/api/trails', trailSchema),
      create: (input) => save('POST', '/api/trails', input, trailSchema, TRAIL_MESSAGES),
      update: (id, input) => save('PUT', `/api/trails/${encodeURIComponent(id)}`, input, trailSchema, TRAIL_MESSAGES),
      remove: async (id) => {
        const res = await send('DELETE', `/api/trails/${encodeURIComponent(id)}`)
        return 'kind' in res ? res : removed(res)
      },
    },
  }
}
