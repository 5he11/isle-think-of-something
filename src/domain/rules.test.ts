import { describe, it, expect, vi } from 'vitest'
import { newRound, stages, defaultSettings, updateRound, roundSchema, type Round } from './types'
import { bank } from '../content/prompts'
import { transition } from './roundStateMachine'
import { SaveQueue } from '../api'
const make = () =>
  newRound(
    {
      profile_id: crypto.randomUUID(),
      settings: defaultSettings,
      seen: [],
      support: {},
      prompts: [],
      adventure: null,
      resume: null,
    },
    bank[0],
    'idea_basket',
  )
describe('Child control', () => {
  it('T05 T06 T54 Stop takes priority even after delayed commits', () => {
    vi.useFakeTimers()
    try {
      for (const stage of stages) {
        const stopped = transition(stage, 'stop')
        expect(stopped).toBe('STOPPED')
        for (const event of ['commit', 'reveal', 'expose', 'finish', 'skip'] as const)
          expect(transition(stopped, event)).toBe(stopped)
      }
      const r = make()
      vi.advanceTimersByTime(3600000)
      expect(r.stage).toBe('FAMILIARITY_CHECK_OPTIONAL')
      expect(transition('GENERATION', 'select')).toBe('GENERATION')
      expect(transition('GENERATION', 'done')).toBe('SELECTION')
    } finally {
      vi.useRealTimers()
    }
  })
  it.each(['STOPPED', 'SKIPPED', 'GENERATION', 'CHILD_COMPLETE'] as const)(
    'T38 T40 T65 round-trips %s without inventing observations',
    (stage) => {
      const r: Round = { ...make(), stage }
      const parsed = roundSchema.parse(JSON.parse(JSON.stringify(r)))
      expect(parsed).toEqual(r)
      expect(parsed.assistance.adult_content_ideas_given).toBeNull()
      expect(parsed.timing.enabled).toBe(false)
      expect(parsed.selection.choice_latency_ms).toBeNull()
      expect(parsed.optional_offline_writing.attempted).toBeNull()
      expect(parsed.reward_context.reward_rules_version).toBe('1.0.0')
      expect(roundSchema.safeParse({ ...r, schema_version: '9' }).success).toBe(false)
    },
  )
  it('T30 T34 T36 T37 only counts child wording, without replacing it', () => {
    const r = make()
    const words = [
      '  bird copy microwave noise',
      'Bird  copy microwave noise ',
      'Bird sounds',
      'An adult idea',
    ]
    r.raw_ideas = words.map((text, k) => ({
      text,
      idea_id: crypto.randomUUID(),
      created_order: k + 1,
      input_mode: 'parent_scribe_verbatim',
      provenance: k === 3 ? 'adult_content_help' : 'child',
    }))
    const a = roundSchema.parse(updateRound(r))
    expect(a.raw_ideas.map((i) => i.text)).toEqual(words)
    expect(a.automatic_exact_distinct_count).toBe(2)
    expect(a.raw_idea_count).toBe(3)
    expect(a.assistance.adult_content_ideas_given).toBe(1)
    a.parent_semantic_duplicate_groups = [[a.raw_ideas[0].idea_id, a.raw_ideas[2].idea_id]]
    expect(updateRound(a).distinct_idea_count).toBe(1)
    a.raw_ideas[0].created_order = 2
    expect(roundSchema.safeParse(a).success).toBe(false)
  })
  it('C03 C05 replays a lost acknowledgement, then saves Stop in order', async () => {
    const jobs: { request_id: string; round: Round }[] = []
    const f = vi.fn(async (_: string, opts: RequestInit) => {
      const body = JSON.parse(String(opts.body))
      jobs.push(body)
      return jobs.length === 1
        ? Response.json({ error: 'Quota' }, { status: 503 })
        : Response.json({ revision: body.round.revision + 1 })
    })
    vi.stubGlobal('fetch', f)
    try {
      const status = vi.fn(),
        saved = vi.fn(),
        q = new SaveQueue(status, saved),
        r = make()
      q.enqueue(r)
      q.enqueue({ ...r, stage: 'STOPPED' })
      await vi.waitFor(() => expect(status).toHaveBeenCalledWith('error', expect.any(Error)))
      expect(saved).not.toHaveBeenCalled()
      await q.flush()
      expect(jobs[0]).toEqual(jobs[1])
      expect(jobs[2].round.stage).toBe('STOPPED')
      expect(jobs[2].round.revision).toBe(1)
      expect(q.unsaved).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('C03 C05 reloading keeps pending revisions but accepts an older restored checkpoint when idle', async () => {
    const jobs: { request_id: string; round: Round; restore_id: string }[] = []
    vi.stubGlobal('fetch', async (_path: string, opts: RequestInit) => {
      const job = JSON.parse(String(opts.body))
      jobs.push(job)
      return jobs.length === 1
        ? Response.json({ error: 'Offline' }, { status: 503 })
        : Response.json({ revision: job.round.revision + 1 })
    })
    try {
      const status = vi.fn()
      const queue = new SaveQueue(status, vi.fn())
      const active = { ...make(), revision: 2 }
      const before = crypto.randomUUID()
      const after = crypto.randomUUID()
      queue.enqueue(active, before)
      await vi.waitFor(() => expect(status).toHaveBeenCalledWith('error', expect.any(Error)))
      queue.resetSavedRevisions()
      queue.enqueue({ ...active, stage: 'STOPPED' }, before)
      await vi.waitFor(() => expect(queue.unsaved).toBe(false))
      expect(jobs[0]).toEqual(jobs[1])
      expect(jobs[2].round.revision).toBe(3)
      queue.resetSavedRevisions()
      queue.enqueue(active, after)
      await vi.waitFor(() => expect(queue.unsaved).toBe(false))
      expect(jobs.map((job) => job.restore_id)).toEqual([before, before, before, after])
      expect(jobs[3].round.revision).toBe(2)
      expect(jobs[3].request_id).not.toBe(jobs[0].request_id)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it('C03 A reconnect before an interrupted POST settles triggers one ordered retry', async () => {
  const requests: { request_id: string; round: Round }[] = []
  let reject!: (cause: Error) => void
  const network = new Promise<Response>((_, fail) => {
    reject = fail
  })
  vi.stubGlobal('fetch', async (_path: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body))
    requests.push(body)
    return requests.length === 1 ? network : Response.json({ revision: body.round.revision + 1 })
  })
  try {
    const report = vi.fn(),
      q = new SaveQueue(report, vi.fn()),
      r = make()
    q.enqueue(r)
    q.enqueue({ ...r, stage: 'STOPPED' })
    q.retry()
    q.retry()
    expect(requests).toHaveLength(1)
    reject(new Error('connection lost'))
    await vi.waitFor(() => expect(q.unsaved).toBe(false))
    expect(requests).toHaveLength(3)
    expect(requests[1]).toEqual(requests[0])
    expect(requests[2].round).toMatchObject({ revision: 1, stage: 'STOPPED' })
    expect(report).toHaveBeenLastCalledWith('confirmed')
  } finally {
    vi.unstubAllGlobals()
  }
})
