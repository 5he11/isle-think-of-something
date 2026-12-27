import { roundSchema, type Family, type Round } from './domain/types'
import type { AdventureState } from './adventure'

// Each unlock owns its requests. Keep the credential out of the React tree.
let session: { token: string } | undefined

// Signal the open parent view without exposing the session in a DOM event.
const revoked = new Set<(renew: boolean) => void>()
export function onParentRejection(listener: (renew: boolean) => void) {
  revoked.add(listener)
  return () => {
    revoked.delete(listener)
  }
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (!path.startsWith('/api/')) throw new Error('Invalid address')
  const post = body !== undefined
  const parent = path.startsWith('/api/parent/') && path !== '/api/parent/login' ? session : undefined
  const res = await fetch(path, {
    method: post ? 'POST' : 'GET',
    headers: {
      ...(post ? { 'Content-Type': 'application/json' } : {}),
      ...(parent ? { 'X-Parent': parent.token } : {}),
    },
    body: post ? JSON.stringify(body) : undefined,
    // A page can freeze immediately after starting the logout request.
    keepalive: path === '/api/parent/logout',
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(25000),
  })
  const json = res.headers.get('Content-Type')?.toLowerCase().includes('application/json')
  // Access can redirect or return an HTML denial. Only the Worker's JSON
  // 403 represents an incorrect PIN or a refused parent session.
  const signIn =
    res.type === 'opaqueredirect' || res.status === 401 || (!json && (res.ok || res.status === 403))
  // A previous session's delayed reply must not lock a newly authorised parent or a child visit.
  if (parent && parent === session && path !== '/api/parent/logout' && (signIn || res.status === 403)) {
    for (const listener of revoked) listener(signIn)
  }
  if (!json) throw new ApiError(signIn ? 401 : res.status, 'Check your connection and family sign-in.')
  const data = (await res.json()) as { error?: string }
  if (!res.ok) throw new ApiError(res.status, data.error || 'Unable to save. Please retry.')
  // A successful response can also arrive after sign-out. Never let it
  // update the next parent's view or start another request on their behalf.
  if (parent && parent !== session && path !== '/api/parent/logout')
    throw new ApiError(403, 'This Parent Mode session has ended.')
  return data as T
}
export async function login(pin: string) {
  // Use a duration measured by the Worker. Counting from before the request
  // also accounts conservatively for round-trip time and device clock skew.
  const start = Date.now()
  const { token, validForMs } = await api<{ token: string; validForMs: number }>('/api/parent/login', {
    pin,
  })
  const deadline = start + validForMs
  if (!Number.isFinite(deadline) || deadline <= Date.now() || validForMs > 1800000)
    throw new ApiError(401, 'Please renew family sign-in.')
  session = { token }
  return deadline
}
export function lock() {
  if (session) void api('/api/parent/logout', {}).catch(() => {})
  session = undefined
}
export async function loadFamily() {
  const owner = session
  const read = (page: number) => {
    if (!owner || owner !== session) throw new ApiError(403, 'This Parent Mode session has ended.')
    return api<Family & { more: boolean; snapshot: string }>('/api/parent/family?page=' + page)
  }
  const first = await read(0)
  let more = first.more
  for (let i = 1; more; i++) {
    const next = await read(i)
    if (next.profile_id !== first.profile_id || next.snapshot !== first.snapshot)
      throw new Error('Profile changed. Please reopen Parent Mode.')
    first.rounds.push(...next.rounds)
    more = next.more
  }
  first.rounds.forEach((r) => roundSchema.parse(r))
  return first
}
export type Receipt = {
  revision: number
  adventure: AdventureState | null
  offer: string | null
  badge?: boolean
}
type Job = { round: Round; request_id: string; restore_id?: string }
// Keep immutable, ordered snapshots only in the open tab. Retry with the
// identical request ID even if D1 committed but its response was lost.
export class SaveQueue {
  private pending: Job[] = []
  private sending = false
  private retryRequested = false
  private revisions = new Map<string, number>()
  constructor(
    private inform: (status: 'pending' | 'confirmed' | 'error', error?: unknown) => void,
    private saved: (round: Round, receipt: Receipt, restoreId?: string) => void,
  ) {}
  get unsaved() {
    return this.pending.length > 0
  }
  // A fresh game can come from an older backup with the same round IDs.
  // Pending requests still need their original revision sequence for retry.
  resetSavedRevisions() {
    if (!this.unsaved) this.revisions.clear()
  }
  discard() {
    if (this.sending) return false
    this.pending = []
    this.revisions.clear()
    return true
  }
  pendingRounds() {
    return this.pending.map((j) => j.round)
  }
  enqueue(round: Round, restore_id?: string) {
    const revision = Math.max(this.revisions.get(round.round_id) ?? 0, round.revision)
    this.revisions.set(round.round_id, revision + 1)
    this.pending.push({
      restore_id,
      round: structuredClone({ ...round, revision }),
      request_id: crypto.randomUUID(),
    })
    void this.flush()
  }
  // A device can reconnect before a failed request settles. Remember that
  // signal once, without starting a second concurrent POST or a retry loop.
  retry() {
    if (this.sending) this.retryRequested = true
    else void this.flush()
  }
  async flush() {
    if (this.sending || !this.unsaved) return
    this.sending = true
    this.inform('pending')
    try {
      while (this.pending.length) {
        const job = this.pending[0]
        const receipt = await api<Receipt>('/api/checkpoint', {
          ...job,
          round: roundSchema.parse(job.round),
        })
        if (receipt.revision !== job.round.revision + 1)
          throw new ApiError(409, 'Check the latest saved copy on the other device.')
        this.retryRequested = false
        this.pending.shift()
        this.saved(job.round, receipt, job.restore_id)
      }
      this.inform('confirmed')
    } catch (err) {
      if (!this.retryRequested) this.inform('error', err)
    } finally {
      this.sending = false
      if (this.retryRequested) {
        this.retryRequested = false
        void this.flush()
      }
    }
  }
}
