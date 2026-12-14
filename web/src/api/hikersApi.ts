import { z } from 'zod'
import type { Hiker, HikerInput } from '../types/hiker.ts'
import type { Park, ParkInput } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

export type Ok<T> = { kind: 'ok'; value: T }
export type Failed = { kind: 'failed' }
/** Access changed mid-call and AuthGate has already been told: the caller just stops. */
export type Interrupted = { kind: 'interrupted' }
export type ListOutcome<T> = Ok<T[]> | Failed | Interrupted
/** The API refused the input. `error` and the issues are codes, worded by `i18n/fr.ts`; '' when the body was unreadable. */
export type Invalid = { kind: 'invalid'; error: string; issues: ApiIssue[] }
/** The API refused the request as things now stand (409), or what it acts on is gone (404): `error` is a code. */
export type Conflict = { kind: 'conflict'; error: string }
export type SaveOutcome<T> = Ok<T> | Invalid | Conflict | Failed | Interrupted
export type RemoveOutcome = { kind: 'ok' } | Failed | Interrupted
export type ParkRemoveOutcome = RemoveOutcome | Conflict
/** The API's `hiker_on_hikes` refusal: the Hiker is on `hikeCount` Hikes, so stays. */
export type OnHikes = { kind: 'on_hikes'; hikeCount: number }
export type HikerRemoveOutcome = RemoveOutcome | OnHikes | Conflict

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
  hikers: {
    list: () => Promise<ListOutcome<Hiker>>
    create: (input: HikerInput) => Promise<SaveOutcome<Hiker>>
    rename: (id: string, input: HikerInput) => Promise<SaveOutcome<Hiker>>
    setOccasional: (id: string, occasional: boolean) => Promise<SaveOutcome<Hiker>>
    /** Says this Hiker is the signed-in person, moving their link from any other Hiker. */
    claim: (id: string) => Promise<SaveOutcome<Hiker>>
    /** Unlinks this Hiker from whichever account has it. */
    unlink: (id: string) => Promise<SaveOutcome<Hiker>>
    remove: (id: string) => Promise<HikerRemoveOutcome>
  }
}

const INTERRUPTED: Interrupted = { kind: 'interrupted' }
const FAILED: Failed = { kind: 'failed' }

const parkSchema = z.object({ id: z.string(), name: z.string() }) satisfies z.ZodType<Park>
const trailSchema = z.object({
  id: z.string(), name: z.string(), parkId: z.string(), parkName: z.string(), lengthKm: z.number(), elevationGainM: z.number().nullable(),
}) satisfies z.ZodType<Trail>
const hikerSchema = z.object({
  id: z.string(), name: z.string(), occasional: z.boolean(), hikeCount: z.number(), linked: z.boolean(), mine: z.boolean(),
}) satisfies z.ZodType<Hiker>

// A refused field, as api/src/http/responses.ts codes it. A code this client doesn't know, or one missing
// its bound, reads as 'unknown'.
const path = z.string()
const issueSchema = z.discriminatedUnion('code', [
  z.object({ path, code: z.literal('too_short'), min: z.number() }),
  z.object({ path, code: z.literal('too_long'), max: z.number() }),
  z.object({ path, code: z.literal('too_small'), min: z.number(), inclusive: z.boolean() }),
  z.object({ path, code: z.literal('too_big'), max: z.number(), inclusive: z.boolean() }),
  z.object({ path, code: z.enum(['invalid_type', 'invalid_format', 'unknown_field', 'invalid', 'park_not_found']) }),
]).or(z.object({ path }).transform((issue) => ({ path: issue.path, code: 'unknown' as const })))
export type ApiIssue = z.infer<typeof issueSchema>

// Error bodies only refine the message: anything malformed reads as no code and no issues.
const errorBodySchema = z.object({ error: z.string().catch(''), issues: z.array(issueSchema).catch([]) })
  .catch({ error: '', issues: [] })

// A refusal that carries a count reads as a failure when the count is missing.
const onHikesSchema = z.object({ error: z.literal('hiker_on_hikes'), hikeCount: z.number() })

const readBody = async (res: Response): Promise<unknown> => res.json().catch(() => undefined)
const readError = async (res: Response) => errorBodySchema.parse(await readBody(res))
const isRefusal = (res: Response) => res.status === 404 || res.status === 409
const removed = (res: Response): RemoveOutcome => (res.ok ? { kind: 'ok' } : FAILED)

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

  const save = async <T>(method: string, path: string, input: unknown, schema: z.ZodType<T>): Promise<SaveOutcome<T>> => {
    const res = await send(method, path, input)
    if ('kind' in res) return res
    if (res.status === 400) return { kind: 'invalid', ...await readError(res) }
    if (isRefusal(res)) return { kind: 'conflict', error: (await readError(res)).error }
    return res.ok ? readOk(res, schema) : FAILED
  }

  return {
    parks: {
      list: () => list('/api/parks', parkSchema),
      create: (input) => save('POST', '/api/parks', input, parkSchema),
      update: (id, input) => save('PUT', `/api/parks/${encodeURIComponent(id)}`, input, parkSchema),
      remove: async (id) => {
        const res = await send('DELETE', `/api/parks/${encodeURIComponent(id)}`)
        if ('kind' in res) return res
        if (res.status === 409) return { kind: 'conflict', error: (await readError(res)).error }
        return removed(res)
      },
    },
    trails: {
      list: () => list('/api/trails', trailSchema),
      create: (input) => save('POST', '/api/trails', input, trailSchema),
      update: (id, input) => save('PUT', `/api/trails/${encodeURIComponent(id)}`, input, trailSchema),
      remove: async (id) => {
        const res = await send('DELETE', `/api/trails/${encodeURIComponent(id)}`)
        return 'kind' in res ? res : removed(res)
      },
    },
    hikers: {
      list: () => list('/api/hikers', hikerSchema),
      create: (input) => save('POST', '/api/hikers', input, hikerSchema),
      rename: (id, input) => save('PUT', `/api/hikers/${encodeURIComponent(id)}`, input, hikerSchema),
      setOccasional: (id, occasional) => save('PUT', `/api/hikers/${encodeURIComponent(id)}/occasional`, { occasional }, hikerSchema),
      claim: (id) => save('POST', `/api/hikers/${encodeURIComponent(id)}/claim`, undefined, hikerSchema),
      unlink: (id) => save('DELETE', `/api/hikers/${encodeURIComponent(id)}/claim`, undefined, hikerSchema),
      remove: async (id) => {
        const res = await send('DELETE', `/api/hikers/${encodeURIComponent(id)}`)
        if ('kind' in res) return res
        if (!isRefusal(res)) return removed(res)
        const body = await readBody(res)
        const onHikes = onHikesSchema.safeParse(body)
        if (onHikes.success) return { kind: 'on_hikes', hikeCount: onHikes.data.hikeCount }
        const { error } = errorBodySchema.parse(body)
        return error === 'hiker_on_hikes' ? FAILED : { kind: 'conflict', error }
      },
    },
  }
}
