import { sweep } from './r2'
import { vi, beforeAll, afterAll, beforeEach, it, expect } from 'vitest'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { readFileSync } from 'node:fs'
import { defaultSettings, newRound, type Family, type Game, type Round } from '../src/domain/types'
import type { Env } from './access'
import worker from './index'
import { Store } from './repository'

const local = 'http://127.0.0.1'
let mf: Miniflare, db: D1Database, env: Env, token: string
const pin = '890123'
async function request(path: string, body?: unknown, key = token, bindings = env) {
  return worker.fetch(
    new Request(local + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Origin: local,
        'X-Parent': key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    bindings,
  )
}
async function call<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await request(path, body)
  if (!res.ok) throw Error(path + ' ' + res.status + ' ' + (await res.text()))
  return (await res.json()) as T
}
async function migrate(file: string) {
  const sql = readFileSync('migrations/' + file + '.sql', 'utf8').replace(/^--.*$/gm, '')
  await db.batch(
    sql
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => db.prepare(x)),
  )
}
async function login() {
  token = (await call<{ token: string }>('parent/login', { pin })).token
}
let g: Game
const family = () => call<Family>('parent/family')
const setup = async () => {
  await call('parent/setup', {
    consent: true,
    settings: {
      ...defaultSettings,
      bank_reviewed: true,
      transfer_enabled: true,
      display_name: 'Synthetic',
    },
  })
  g = await call<Game>('game')
}
beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'test',
          compatibilityDate: '2026-06-01',
          modules: true,
          script: 'export default {fetch(){return new Response(null)}}',
          d1Databases: ['DB'],
          r2Buckets: ['BACKUPS'],
        },
      ],
    }),
  )
  db = (await mf.getD1Database('DB')) as unknown as D1Database
  env = { LOCAL_DEV: 'true', PARENT_PIN: pin, DB: db, ASSETS: {} as Fetcher }
  await migrate('0001_family')
  await login()
  await call('parent/setup', { consent: true, settings: defaultSettings })
  await migrate('0002_paper')
  expect((await family()).settings).toEqual(defaultSettings)
}, 30000)
afterAll(async () => {
  await mf?.dispose()
})
beforeEach(async () => {
  await db.batch(['profiles', 'pin_attempts', 'adult_sessions'].map((t) => db.prepare('DELETE FROM ' + t)))
  await login()
  await setup()
})
function visit(action: Round['actions'][number] = 'idea_added', pool = 'training') {
  const r = newRound(
    g,
    g.prompts.find((p) => p.training_or_probe === pool && p.genre === 'story')!,
    'idea_basket',
  )
  r.actions = [action]
  r.stage = 'GENERATION'
  if (action === 'idea_added')
    r.raw_ideas.push({
      idea_id: crypto.randomUUID(),
      text: ' bird copy microwave noise  ',
      created_order: 1,
      provenance: 'child',
    })
  return r
}
const save = (round: Round, request_id = crypto.randomUUID()) =>
  call<{ revision: number; offer: string | null }>('checkpoint', {
    round,
    request_id,
  })
it('C01 T46 rejects anonymous and child sessions, rate limits PINs, relocks on exit and expiry', async () => {
  expect((await request('game', undefined, '', { ...env, LOCAL_DEV: undefined })).status).toBe(401)
  expect((await request('parent/family', undefined, '')).status).toBe(403)
  expect((await request('parent/export', {}, '')).status).toBe(403)
  expect((await request('game')).headers.get('cache-control')).toContain('no-store')
  expect((await request('unknown')).status).toBe(404)
  expect(g.settings.display_name).toBe('')
  await call('parent/logout', {})
  expect((await request('parent/family')).status).toBe(403)
  await login()
  await db.prepare('UPDATE adult_sessions SET expires=0').run()
  expect((await request('parent/family')).status).toBe(403)
  for (let i = 0; i < 5; i++) expect((await request('parent/login', { pin: '000000' })).status).toBe(403)
  expect((await request('parent/login', { pin })).status).toBe(429)
})
it('T13 T14 T22 repeat checkpoint, lost reply, cold load, repair and one reveal', async () => {
  const r = visit()
  const id = crypto.randomUUID()
  const first = await save(r, id)
  expect(await save(r, id)).toEqual(first)
  expect(first.offer).toBeNull()
  expect((await call<Game>('game')).resume?.raw_ideas).toEqual(r.raw_ideas)
  await db
    .prepare("UPDATE profiles SET adventure=json_set(adventure,'$.unique_eligible_visit_count',42)")
    .run()
  await call('game')
  r.revision = 1
  r.stage = 'CHILD_COMPLETE'
  const result = await save(r)
  expect(result.offer).toBe('flag_symbols_v1')
  const f = await family()
  expect(f.adventure.unique_eligible_visit_count).toBe(1)
  expect(f.adventure.unlocked_milestone_ids).toEqual(['first_landing'])
  const reveal = () => call('reveal', { pool: result.offer, round_id: r.round_id })
  expect(await reveal()).toEqual({ ok: true })
  expect(await reveal()).toEqual({ ok: false })
  expect((await call<Game>('game')).resume).toBeNull()
})
it('T15 a failed final statement rolls back the checkpoint, exposure and island', async () => {
  const store = new Store(db),
    p = (await store.profile())!
  const r = visit()
  await expect(
    store.run(p, [
      store.save(r),
      store.query('INSERT INTO exposure VALUES(?,?)', p.id, r.prompt_id),
      store.query("UPDATE profiles SET adventure=json_set(adventure,'$.unique_eligible_visit_count',1)"),
      store.db.prepare('INSERT INTO transaction_guard VALUES(0)'),
    ]),
  ).rejects.toThrow()
  expect(await store.seen(p.id)).toHaveLength(0)
  expect((await family()).adventure.unique_eligible_visit_count).toBe(0)
  expect((await family()).rounds).toHaveLength(0)
})
it('C02 simultaneous devices and later notes keep confirmed wording, reject stale versions and redact observations', async () => {
  const r = visit()
  const race = await Promise.all(
    [1, 2].map(() => request('checkpoint', { round: r, request_id: crypto.randomUUID() })),
  )
  expect(race.map((x) => x.status).sort()).toEqual([200, 409])
  const saved = (await family()).rounds[0]
  saved.observation.notes = 'Only adults'
  saved.raw_ideas[0].text = 'Attempted replacement'
  await call('parent/observe', { round: saved })
  expect(
    (
      await request('checkpoint', {
        request_id: crypto.randomUUID(),
        round: saved,
      })
    ).status,
  ).toBe(409)
  expect((await family()).rounds[0].observation.notes).toBe('Only adults')
  const resume = (await call<Game>('game')).resume!
  expect(resume.raw_ideas).toEqual(r.raw_ideas)
  expect(resume.observation.notes).toBeNull()
  await save(resume)
  expect((await family()).rounds[0].observation.notes).toBe('Only adults')
})
it('T28 T29 reward settings change only the island', async () => {
  const r = visit('skip')
  await save(r)
  const settings = (await family()).settings
  await call('parent/settings', {
    settings: { ...settings, reward_system_enabled: false },
  })
  const disabled = visit()
  disabled.stage = 'CHILD_COMPLETE'
  expect((await save(disabled)).offer).toBeNull()
  expect((await call<Game>('game')).adventure).toBeNull()
  await call('parent/settings', { settings })
  expect((await call<Game>('game')).adventure?.unlocked_milestone_ids).toEqual(['first_landing'])
  expect((await family()).rounds[0].raw_ideas).toEqual(disabled.raw_ideas)
  for (const record_hidden of [false, true]) {
    await call('parent/settings', {
      settings: { ...settings, island_visible: false, record_hidden },
    })
    expect((await save(visit('stop'))).offer).toBeNull()
    expect((await family()).adventure.unique_eligible_visit_count).toBe(record_hidden ? 2 : 1)
  }
})
it.each(['keep', 'remove', 'rewind'])(
  'T35 T41 exposure survives deletion with %s and a stale tablet cannot resurrect the round',
  async (mode) => {
    const r = visit('skip', 'transfer_probe')
    await save(r)
    await call('decorate', { pool: 'flag_symbols_v1', item: 'shell' })
    await call('parent/delete', { round_id: r.round_id, mode, confirm: true })
    const data = await family()
    expect(data.rounds).toHaveLength(0)
    expect(data.adventure.unique_eligible_visit_count).toBe(mode === 'keep' ? 1 : 0)
    expect(data.adventure.cosmetic_inventory).toEqual(mode === 'rewind' ? [] : ['shell'])
    expect((await call<Game>('game')).seen).toContain(r.prompt_id)
    await expect(save(r)).rejects.toThrow(/409/)
    await expect(save(visit('skip', 'transfer_probe'))).rejects.toThrow(/409/)
    const backup = await call('parent/backup')
    await call('parent/restore', { backup, confirm: true })
    expect(await family()).toEqual(data)
  },
)
it('T42 T43 T44 T45 T47 export, backup migration, delete all, validate and restore twice', async () => {
  const r = visit()
  await save(r)
  await call('decorate', { pool: 'flag_symbols_v1', item: 'leaf' })
  await call('parent/export', {
    round_ids: [r.round_id],
    submission: {
      status: 'copied_by_parent',
      method: 'clipboard',
      submitted_by_parent: false,
    },
  })
  const expected = await family()
  expect(expected.rounds[0].chatgpt_submission.submitted_by_parent).toBe(false)
  const backup = await call<Family>('parent/backup')
  const old = { ...backup, version: '1.0.0' }
  delete old.paper
  await call('parent/delete-all', { confirm: true })
  expect(await call('game')).toBeNull()
  await login()
  await call('parent/restore', { backup: old, confirm: false })
  expect(await call('game')).toBeNull()
  await call('parent/restore', { backup: old, confirm: true })
  await call('parent/restore', {
    backup: { ...backup, events: [...backup.events, ...backup.events] },
    confirm: true,
  })
  await expect(
    call('parent/restore', {
      backup: { ...backup, profile_id: crypto.randomUUID() },
      confirm: true,
    }),
  ).rejects.toThrow(/400/)
  expect(await family()).toEqual(expected)
})
it('C05 no subscription required, optional private R2 saves, retention and delete-all', async () => {
  expect((await request('parent/snapshots')).status).toBe(404)
  await save(visit())
  const create = { days: 7, confirm: true }
  const bucket = (await mf.getR2Bucket('BACKUPS')) as unknown as R2Bucket
  try {
    env.BACKUPS = bucket
    expect((await request('parent/snapshot', create, '')).status).toBe(403)
    expect((await request('parent/snapshot', { ...create, confirm: false })).status).toBe(400)
    const { id } = await call<{ id: string }>('parent/snapshot', create)
    const [obj] = await call<{ id: string; days: number }[]>('parent/snapshots')
    expect(obj).toMatchObject({ id, days: 7, version: '1.1.0' })
    const file = await call('parent/read-snapshot', { id })
    expect(file).toEqual(await call('parent/backup'))
    await call('parent/restore', { backup: file, confirm: true })
    await call('parent/delete-snapshot', { id, confirm: true })
    expect((await request('parent/read-snapshot', { id })).status).toBe(404)
    await call('parent/snapshot', create)
    const day = 86400000
    const expiry = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + day * 8)
    try {
      expect(await sweep(bucket)).toEqual([])
      expect((await bucket.list()).objects).toHaveLength(0)
    } finally {
      expiry.mockRestore()
    }
    env.BACKUPS = {
      put: async () => {
        throw Error('Simulated upload failure')
      },
      delete: async (key: string) => bucket.delete(key),
    } as unknown as R2Bucket
    expect((await request('parent/snapshot', create)).status).toBe(503)
    expect((await bucket.list()).objects).toHaveLength(0)
    env.BACKUPS = bucket
    await call('parent/snapshot', create)
    env.BACKUPS = {
      ...bucket,
      list: () => Promise.reject(new Error('Simulated network failure')),
    } as R2Bucket
    expect((await request('parent/delete-all', { confirm: true })).status).toBe(503)
    expect((await family()).rounds).toHaveLength(1)
    env.BACKUPS = bucket
    await call('parent/delete-all', { confirm: true })
    expect((await bucket.list()).objects).toHaveLength(0)
  } finally {
    delete env.BACKUPS
  }
})
it('C03 identical duplicate Stop requests both acknowledge the committed revision', async () => {
  const r = visit('clue_requested')
  r.actions.push('stop')
  r.stage = 'STOPPED'
  r.skips.round_stopped_early = true
  const id = crypto.randomUUID()
  const [a, b] = await Promise.all([save(r, id), save(r, id)])
  expect(a).toEqual(b)
  expect(a.offer).toBeNull()
  const data = await family()
  expect(data.adventure.unique_eligible_visit_count).toBe(1)
  expect(data.adventure.badge_ids).toEqual(expect.arrayContaining(['CLUE_EXPLORER', 'SAFE_STOP']))
  expect((await call<Game>('game')).resume).toBeNull()
})
it('C05 failed storage keeps the confirmed record and the backup readable', async () => {
  const r = visit()
  await save(r)
  const unavailable = {
    prepare: () => {
      throw Error('D1 daily quota exceeded')
    },
  } as unknown as D1Database
  const failure = await request(
    'checkpoint',
    { round: { ...r, revision: 1 }, request_id: crypto.randomUUID() },
    token,
    { ...env, DB: unavailable },
  )
  expect(failure.status).toBe(503)
  expect(await failure.text()).toContain('Storage limit')
  expect((await call<Family>('parent/backup')).rounds[0].revision).toBe(1)
})
it('P1#43 withdrawal on another device preserves confirmed times but never adds new measures', async () => {
  const settings = (await family()).settings
  await call('parent/settings', {
    settings: { ...settings, timing_enabled: true },
  })
  g = await call<Game>('game')
  const r = visit()
  const before = r.timing.round_started_at
  await save(r)
  await call('parent/settings', { settings })
  r.revision++
  r.timing.round_finished_at = new Date().toISOString()
  r.stage = 'CHILD_COMPLETE'
  await save(r)
  const final = (await family()).rounds[0]
  expect(final.timing.round_started_at).toBe(before)
  expect(final.timing.round_finished_at).toBeNull()
})
it('P1#42 only approved latest family prompts appear, edits preserve exposure through restore', async () => {
  const p = {
    ...g.prompts.find((t) => t.training_or_probe === 'transfer_probe')!,
    prompt_id: 'synthetic_test',
    prompt_version: '1.0.0',
  }
  await call('parent/prompts', { prompts: [p] })
  const exposed = newRound(g, p, 'idea_basket')
  await save(exposed)
  await call('parent/prompts', {
    prompts: [{ ...p, prompt_version: '1.0.1', review_status: 'disabled' }],
  })
  expect((await call<Game>('game')).prompts.some((t) => t.prompt_id === p.prompt_id)).toBe(false)
  const updated = {
    ...p,
    prompt_version: '1.0.2',
    prompt_text: 'Describe a leafy park.',
  }
  await call('parent/prompts', { prompts: [updated] })
  await expect(save(newRound(g, updated, 'idea_basket'))).rejects.toThrow(/409/)
  const backup = await call<Family>('parent/backup')
  await call('parent/restore', { backup, confirm: true })
  expect((await family()).rounds[0].prompt_text).toBe(p.prompt_text)
  expect((await family()).prompts).toHaveLength(3)
})
it('C06 release files and the validated catalogue agree on every field', async () => {
  const { approvedPrompts } = await import('../src/content/prompts')
  const { reviewedBank, reviewedById } = await import('./catalogue')
  expect(reviewedBank).toEqual(approvedPrompts(true))
  expect(reviewedById.size).toBe(300)
  expect(g.prompts).toEqual(reviewedBank)
})
it('A 150-round refresh projects support without reading whole records or replaying the event log', async () => {
  const { supportFor } = await import('../src/parent/adaptation')
  const { explore } = await import('../src/adventure')
  const store = new Store(db)
  const p = (await store.profile())!
  const settings = p.settings
  const rounds: Round[] = []
  const events: Family['events'] = []
  const privateText = 'Private sample for the parent only'
  const prompts = g.prompts.filter((t) => t.training_or_probe === 'training')
  for (let n = 0; n < 150; n++) {
    const prompt = prompts[n % prompts.length]
    const r = newRound(g, prompt, 'idea_basket')
    r.actions = ['idea_added', 'round_complete']
    r.stage = 'CHILD_COMPLETE'
    r.revision = 1
    r.assistance.adult_content_ideas_given = n % 9 === 0 ? null : 0
    r.observation.assessed = n % 17 !== 0
    r.observation.interrupted = n % 11 === 0
    r.observation.distress = n % 13 === 0
    r.observation.invalid = n % 19 === 0
    r.observation.inaccessible = n % 10 < 3
    r.observation.notes = privateText
    r.raw_ideas = [
      { idea_id: crypto.randomUUID(), text: privateText, provenance: 'child', created_order: 1 },
    ]
    r.raw_idea_count = 1
    if (n % 7 < 2) {
      r.assistance.child_requested_hint_count = 1
      r.ideas_before_first_requested_cue = 0
    }
    const d = explore(
      p.adventure,
      {
        round_id: r.round_id,
        prompt_seen: true,
        intentional_action: 'idea_added',
        genre: r.genre,
        training_or_probe: r.training_or_probe,
      },
      [],
    )
    events.push(...d.events)
    r.reward_context.reward_event_ids = d.events.map((e) => e.reward_event_id)
    r.reward_context.eligible_participation_event = true
    p.adventure = d.state
    rounds.push(r)
  }
  await store.run(p, [
    store.update(p),
    ...store.bulk(p.id, 'rounds', rounds),
    ...store.bulk(p.id, 'events', events),
    ...store.bulk(
      p.id,
      'exposure',
      rounds.map((r) => r.prompt_id),
    ),
  ])
  const fullTransfers = vi.spyOn(Store.prototype, 'rounds')
  const replay = vi.spyOn(Store.prototype, 'events')
  try {
    const summary = await store.instructionalHistory(p.id)
    expect(JSON.stringify(summary)).not.toContain(privateText)
    expect(JSON.stringify(summary).length).toBeLessThan(JSON.stringify(rounds).length / 10)
    const session = await call<Game>('game')
    expect(JSON.stringify(session)).not.toContain(privateText)
    expect(session.resume).toBeNull()
    expect(session.adventure?.current_chapter).toBe('island_seasons')
    for (const genre of ['story', 'opinion', 'description'] as const) {
      const key = genre + ':idea_basket'
      expect(session.support[key]).toBe(
        supportFor(rounds, genre, 'idea_basket', settings.overrides[key], settings.inaccessible_threshold)
          .level,
      )
    }
    expect(fullTransfers).not.toHaveBeenCalled()
    expect(replay).not.toHaveBeenCalled()
  } finally {
    fullTransfers.mockRestore()
    replay.mockRestore()
  }
  const second = await call<Family>('parent/family?page=1')
  expect(second.rounds.map((r) => r.round_id)).toEqual(
    rounds
      .slice()
      .reverse()
      .slice(40, 80)
      .map((r) => r.round_id),
  )
})
it('Resetting cosmetic choices keeps learning records and removes only selection references', async () => {
  const r = visit()
  await save(r)
  for (const item of ['sun', 'leaf', 'shell']) await call('decorate', { item, pool: 'flag_symbols_v1' })
  const initial = await family()
  await call('parent/reset-cosmetics', {})
  const after = await family()
  expect(after.rounds[0].raw_ideas).toEqual(initial.rounds[0].raw_ideas)
  expect(after.rounds[0].reward_context.cosmetic_choice_selected).toBeNull()
  expect(after.events).toEqual(initial.events.filter((e) => e.event_type !== 'cosmetic_selected'))
  expect(after.adventure.deferred_cosmetic_choices).toEqual(['flag_symbols_v1'])
  const backup = await call('parent/backup')
  await call('parent/restore', { backup, confirm: false })
})
