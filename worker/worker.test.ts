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
const reviewFile = (backup: unknown) =>
  call<{ rounds: number; events: number; review: string | null }>('parent/restore', {
    backup,
    confirm: false,
  })
async function restoreFile(backup: unknown) {
  const { review } = await reviewFile(backup)
  await call('parent/restore', { backup, confirm: true, review })
}
const updateSettings = async (settings: Family['settings']) =>
  call('parent/settings', { settings, settings_revision: (await family()).settings_revision })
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
  await migrate('0003_probe_reservations')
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
it('C01 accepts exact passphrases, preserving spaces, case, punctuation and leading zeroes', async () => {
  for (const value of ['012345678901', '0Sea breeze!7', '  Café #17 + ', 'shell'.repeat(25) + 'ABC']) {
    const bindings = { ...env, PARENT_PIN: value }
    const submit = (pin: string) => request('parent/login', { pin }, '', bindings)
    for (const altered of new Set([
      value.slice(1),
      value.toLowerCase(),
      value.trim(),
      value.replace(' ', ''),
    ])) {
      if (altered !== value) expect((await submit(altered)).status).toBe(403)
    }
    expect((await submit(value)).status).toBe(200)
  }
})

it('C01 rejects invalid inputs before counting a PIN attempt and explains a configuration error privately', async () => {
  for (const value of ['', '12345', '      ', 'a'.repeat(129), 'test\nvalue']) {
    expect((await request('parent/login', { pin: value }, '')).status).toBe(400)
  }
  expect(await db.prepare('SELECT COUNT(*) AS n FROM pin_attempts').first('n')).toBe(0)
  for (const value of [undefined, '12345', '      ', 'a'.repeat(129)]) {
    const reply = await request('parent/login', { pin }, '', { ...env, PARENT_PIN: value })
    expect(reply.status).toBe(503)
    const text = await reply.text()
    expect(text).toContain('PARENT_PIN')
    expect(text).toContain('6 to 128 characters')
    if (value) expect(text).not.toContain(value)
    expect(text).not.toContain(pin)
  }
})

it('T13 T14 T22 repeat checkpoint, lost reply, cold load, repair and one reveal', async () => {
  const r = visit()
  const id = crypto.randomUUID()
  const first = await save(r, id)
  expect(await save(r, id)).toEqual(first)
  expect(first.offer).toBeNull()
  // One milestone unlocks both items. Only the flag has a choice of decoration.
  const { default: rules } = await import('../src/content/milestones.json')
  const landed = await family()
  expect(landed.events.filter((e) => e.event_type === 'milestone_unlocked')).toMatchObject([
    { event_key: 'first_landing', round_id: r.round_id },
  ])
  const unlocked = rules.milestones.filter((m) => landed.adventure.unlocked_milestone_ids.includes(m.id))
  expect(unlocked).toMatchObject([
    { id: 'first_landing', unlock: ['harbour_flag', 'garden_seed'], choice_pool: 'flag_symbols_v1' },
  ])
  expect(landed.events.filter((e) => e.event_type === 'cosmetic_choice_offered')).toMatchObject([
    { event_key: 'first_landing', round_id: r.round_id, payload: { pool: 'flag_symbols_v1' } },
  ])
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
  expect(f.events.filter((e) => e.event_type === 'milestone_unlocked')).toEqual(
    landed.events.filter((e) => e.event_type === 'milestone_unlocked'),
  )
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
it('C02 T41 deletion needs the revision reviewed by the parent, including on older tabs', async () => {
  await save(visit())
  await call('decorate', { pool: 'flag_symbols_v1', item: 'leaf' })
  const round = (await family()).rounds[0]
  round.parent_observation = 'Newer laptop note'
  await call('parent/observe', { round })
  const confirmed = await call<Family>('parent/backup')
  const deletion = { round_id: round.round_id, mode: 'rewind', confirm: true }
  for (const body of [deletion, { ...deletion, revision: round.revision }]) {
    const res = await request('parent/delete', body)
    expect(res.status).toBe(409)
    expect(await res.text()).toContain('Nothing was deleted')
    expect(await call('parent/backup')).toEqual(confirmed)
  }
  await call('parent/delete', { ...deletion, revision: confirmed.rounds[0].revision })
  const after = await family()
  expect(after.rounds).toEqual([])
  expect(after.events).toEqual([])
  expect(after.adventure.cosmetic_inventory).toEqual([])
})
it('C02 the transaction guard protects a note saved between the revision check and deletion', async () => {
  await save(visit())
  const before = await family()
  const round = before.rounds[0]
  const run = Store.prototype.run
  const guard = vi.spyOn(Store.prototype, 'run')
  guard.mockImplementationOnce(async function (this: Store, p, ops) {
    await call('parent/observe', { round: { ...round, parent_observation: 'Concurrent note' } })
    return run.call(this, p, ops)
  })
  try {
    const { round_id, revision } = round
    const res = await request('parent/delete', { round_id, revision, mode: 'rewind', confirm: true })
    expect(res.status).toBe(409)
    const after = await family()
    expect(after.rounds[0].parent_observation).toBe('Concurrent note')
    expect(after.events).toEqual(before.events)
    expect(after.adventure).toEqual(before.adventure)
  } finally {
    guard.mockRestore()
  }
})
it('T28 T29 reward settings change only the island', async () => {
  const r = visit('skip')
  await save(r)
  const settings = (await family()).settings
  await updateSettings({ ...settings, reward_system_enabled: false })
  const disabled = visit()
  disabled.stage = 'CHILD_COMPLETE'
  expect((await save(disabled)).offer).toBeNull()
  expect((await call<Game>('game')).adventure).toBeNull()
  await updateSettings(settings)
  expect((await call<Game>('game')).adventure?.unlocked_milestone_ids).toEqual(['first_landing'])
  expect((await family()).rounds[0].raw_ideas).toEqual(disabled.raw_ideas)
  for (const record_hidden of [false, true]) {
    await updateSettings({ ...settings, island_visible: false, record_hidden })
    expect((await save(visit('stop'))).offer).toBeNull()
    expect((await family()).adventure.unique_eligible_visit_count).toBe(record_hidden ? 2 : 1)
  }
})
it.each(['keep', 'remove', 'rewind'])(
  'T35 T41 exposure survives deletion with %s and a stale tablet cannot resurrect the round',
  async (mode) => {
    const r = visit('skip', 'transfer_probe')
    const { revision } = await save(r)
    await call('decorate', { pool: 'flag_symbols_v1', item: 'shell' })
    await call('parent/delete', { round_id: r.round_id, revision, mode, confirm: true })
    const data = await family()
    expect(data.rounds).toHaveLength(0)
    expect(data.adventure.unique_eligible_visit_count).toBe(mode === 'keep' ? 1 : 0)
    expect(data.adventure.cosmetic_inventory).toEqual(mode === 'rewind' ? [] : ['shell'])
    expect((await call<Game>('game')).seen).toContain(r.prompt_id)
    await expect(save(r)).rejects.toThrow(/409/)
    await expect(save(visit('skip', 'transfer_probe'))).rejects.toThrow(/409/)
    const backup = await call('parent/backup')
    await restoreFile(backup)
    expect(await family()).toEqual({ ...data, restore_id: expect.any(String) })
  },
)
it('C02 C05 file restore cannot erase a note saved after the preview without a fresh review', async () => {
  await save(visit())
  const backup = await call<Family>('parent/backup')
  const preview = await reviewFile(backup)
  expect(preview).toMatchObject({ rounds: 1, events: backup.events.length, review: expect.any(String) })
  const round = { ...backup.rounds[0], parent_observation: 'Laptop note added during tablet review' }
  await call('parent/observe', { round })
  const updated = await call<Family>('parent/backup')
  expect(updated.rounds[0].parent_observation).toBe(round.parent_observation)
  for (const fields of [{ review: preview.review }, {}, { review: null }]) {
    const res = await request('parent/restore', { backup, confirm: true, ...fields })
    expect(res.status).toBe(409)
    expect(await call('parent/backup')).toEqual(updated)
  }
  await restoreFile(backup)
  expect(await call('parent/backup')).toEqual(backup)
})
it('T42 T43 T44 T45 T47 export, backup migration, delete all, validate and restore twice', async () => {
  const r = visit()
  await save(r)
  const round = (await family()).rounds[0]
  round.observation.assessed = true
  round.observation.notes = 'Synthetic observation'
  await call('parent/observe', { round })
  await call('parent/paper', {
    date: r.local_date,
    prompt: 'A postcard from a tree',
    writing: round.optional_offline_writing,
    notes: 'Synthetic paper note',
  })
  await call('parent/prompts', {
    prompts: [{ ...g.prompts[0], prompt_id: 'family_delete_test', author_source: 'parent' }],
  })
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
  const removed = visit('skip')
  const { revision } = await save(removed)
  await call('parent/delete', { round_id: removed.round_id, revision, mode: 'keep', confirm: true })
  const probe = g.prompts.find((p) => p.training_or_probe === 'transfer_probe')!
  await call('probe', { round: newRound(g, probe, 'idea_basket'), cancel: false })
  // Check the underlying rows, including data embedded in the profile and round JSON.
  const counts = db.prepare(`SELECT
    (SELECT count(*) FROM profiles) AS profiles,
    (SELECT count(*) FROM profiles WHERE json_array_length(adventure,'$.unlocked_milestone_ids')>0) AS islands,
    (SELECT count(*) FROM rounds) AS rounds,
    (SELECT count(*) FROM rounds WHERE json_extract(record,'$.observation.notes') IS NOT NULL) AS observations,
    (SELECT count(*) FROM paper) AS paper,
    (SELECT count(*) FROM prompts) AS prompts,
    (SELECT count(*) FROM reward_events) AS rewards,
    (SELECT count(*) FROM checkpoints) AS checkpoints,
    (SELECT count(*) FROM exposure) AS exposure,
    (SELECT count(*) FROM probe_reservations) AS reservations,
    (SELECT count(*) FROM deleted) AS deleted,
    (SELECT count(*) FROM adult_sessions) AS sessions`)
  const beforeDelete = (await counts.first<Record<string, number>>())!
  for (const [name, count] of Object.entries(beforeDelete)) expect(count, name).toBeGreaterThan(0)
  await call('parent/delete-all', { confirm: true })
  expect(await call('game')).toBeNull()
  expect(await counts.first()).toEqual(Object.fromEntries(Object.keys(beforeDelete).map((k) => [k, 0])))
  expect((await request('parent/family')).status).toBe(403)
  await login()
  const { review } = await reviewFile(old)
  expect(review).toBeNull()
  expect((await request('parent/restore', { backup: old, confirm: true })).status).toBe(409)
  expect(await call('game')).toBeNull()
  await call('parent/restore', { backup: old, confirm: true, review })
  await restoreFile({ ...backup, events: [...backup.events, ...backup.events] })
  await expect(
    call('parent/restore', {
      backup: { ...backup, profile_id: crypto.randomUUID() },
      confirm: true,
    }),
  ).rejects.toThrow(/400/)
  expect(await family()).toEqual({ ...expected, restore_id: expect.any(String) })
})
type StoredCopy = { backup: Family; reference: { snapshot_id: string; etag: string; review: string } }
async function snapshotRequest(days = 7) {
  const { review } = await call<{ review: string }>('parent/snapshot-preview')
  return { days, confirm: true, review }
}
it('C05 no subscription required, optional private R2 saves, retention and delete-all', async () => {
  expect((await request('parent/snapshots')).status).toBe(404)
  await save(visit())
  const bucket = (await mf.getR2Bucket('BACKUPS')) as unknown as R2Bucket
  try {
    env.BACKUPS = bucket
    const create = await snapshotRequest()
    expect((await request('parent/snapshot', create, '')).status).toBe(403)
    expect((await request('parent/snapshot', { ...create, confirm: false })).status).toBe(400)
    const { id } = await call<{ id: string }>('parent/snapshot', create)
    const [obj] = await call<{ id: string; days: number }[]>('parent/snapshots')
    expect(obj).toMatchObject({ id, days: 7, version: '1.1.0' })
    const { backup: file, reference } = await call<StoredCopy>('parent/read-snapshot', { id })
    expect(file).toEqual(await call('parent/backup'))
    await call('parent/restore', { backup: reference, confirm: true })
    await call('parent/delete-snapshot', { id, confirm: true })
    expect((await request('parent/read-snapshot', { id })).status).toBe(404)
    await call('parent/snapshot', await snapshotRequest())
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
    expect((await request('parent/snapshot', await snapshotRequest())).status).toBe(503)
    expect((await bucket.list()).objects).toHaveLength(0)
    env.BACKUPS = bucket
    await call('parent/snapshot', await snapshotRequest())
    env.BACKUPS = {
      ...bucket,
      list: () => Promise.reject(new Error('Simulated network failure')),
    } as R2Bucket
    const deletion = { confirm: true, restore_id: (await family()).restore_id }
    expect((await request('parent/delete-all', deletion)).status).toBe(503)
    expect((await family()).rounds).toHaveLength(1)
    env.BACKUPS = bucket
    await call('parent/delete-all', deletion)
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
  await updateSettings({ ...settings, timing_enabled: true })
  g = await call<Game>('game')
  const r = visit()
  const before = r.timing.round_started_at
  await save(r)
  await updateSettings(settings)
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
  await restoreFile(backup)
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
  await reviewFile(backup)
})

it('T35 only one device can expose the same reserved topic and no visit precedes an action', async () => {
  const attempt = () =>
    newRound(
      g,
      g.prompts.find((p) => p.training_or_probe === 'transfer_probe')!,
      'idea_basket',
    )
  const result = await Promise.allSettled([save(attempt()), save(attempt())])
  expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(result.find((r) => r.status === 'rejected')?.reason.message).toMatch(/409/)
  const f = await family()
  expect(f.rounds).toHaveLength(1)
  expect(f.events).toEqual([])
  expect(f.rounds[0].prompt_seen_before).toBe(false)
})

it('T45 old wording, retired exposure and decorations survive an additive catalogue and topic update', async () => {
  const { bank } = await import('../src/content/prompts')
  const { default: catalogue } = await import('../src/content/cosmetics.json')
  const r = visit()
  r.stage = 'CHILD_COMPLETE'
  await save(r)
  await call('decorate', { item: 'shell', pool: 'flag_symbols_v1' })
  const other = visit()
  const retired = bank.find((p) => p.genre === 'story' && p.prompt_id !== r.prompt_id)!
  other.prompt_id = retired.prompt_id
  other.prompt_text = retired.prompt_text
  const { revision } = await save(other)
  await call('parent/delete', { round_id: other.round_id, revision, confirm: true, mode: 'keep' })
  const before = await family()
  const file = await call<Family & { bank_versions?: Record<string, string> }>('parent/backup')
  delete file.bank_versions // Historical exports predate this optional field.
  const original = [...bank]
  const oldVersion = catalogue.version
  const index = bank.findIndex((p) => p.prompt_id === r.prompt_id)
  try {
    bank[index] = { ...bank[index], prompt_text: 'A child visits an orchard.', prompt_version: '1.0.1' }
    bank.splice(bank.indexOf(retired), 1)
    catalogue.version = '1.1.0'
    catalogue.pools.push({ ...catalogue.pools[0], id: 'new_pool' })
    await restoreFile(file)
    const after = await family()
    expect(after.rounds).toEqual(before.rounds)
    expect(after.adventure).toEqual(before.adventure)
    expect(after.events).toEqual(before.events)
    expect(after.settings.bank_reviewed).toBe(false)
    expect((await call<Game>('game')).seen).toEqual(
      expect.arrayContaining([r.prompt_id, retired.prompt_id]),
    )
    const tampered = structuredClone(file)
    tampered.rounds[0].prompt_text = 'A child visits an orchard.'
    for (const backup of [tampered, { ...file, catalogue_version: '2.0.0' }]) {
      await expect(call('parent/restore', { backup, confirm: true })).rejects.toThrow(/400/)
    }
    expect(await family()).toEqual(after)
  } finally {
    bank.splice(0, bank.length, ...original)
    catalogue.version = oldVersion
    catalogue.pools.pop()
  }
})

it('T35 holds a cross-device claim without recording an unseen topic, even if Stop interrupts', async () => {
  const r = newRound(
    g,
    g.prompts.find((p) => p.training_or_probe === 'transfer_probe')!,
    'idea_basket',
  )
  const other = { ...r, round_id: crypto.randomUUID() }
  const claim = (round: Round, cancel = false) => call('probe', { round, cancel })
  await claim(r)
  await claim(r)
  await expect(claim(other)).rejects.toThrow(/409/)
  await claim(other, true)
  await expect(save(other)).rejects.toThrow(/409/)
  const held = await call<Game>('game')
  expect(held.resume).toBeNull()
  expect(held.seen).toContain(r.prompt_id)
  expect((await family()).rounds).toEqual([])
  expect(await new Store(db).seen(g.profile_id)).toEqual([])
  await claim(r, true)
  expect((await call<Game>('game')).seen).not.toContain(r.prompt_id)
  await claim(other)
  await save(other)
  await claim(other, true)
  expect(await new Store(db).seen(g.profile_id)).toEqual([r.prompt_id])
  await expect(claim(r)).rejects.toThrow(/409/)
  expect((await family()).events).toEqual([])
})

it('#32 Session context is parent-only. A choice deferred and later selected preserves both observations.', async () => {
  const r = visit()
  const session = {
    id: crypto.randomUUID(),
    opened_island: true,
    new_round_from_harbour: false,
    followed_reveal: false,
    visible: true,
    notifications: true,
  }
  r.reward_context.session = session
  await save(r)
  expect((await call<Game>('game')).resume?.reward_context.session).toBeUndefined()
  r.stage = 'CHILD_COMPLETE'
  r.revision = 1
  const { offer: pool } = await save(r)
  expect((await call<{ ok: boolean }>('reveal', { round_id: r.round_id, pool })).ok).toBe(true)
  await call('decorate', { pool, item: null, exit: 'later', round_id: r.round_id })
  await call('decorate', { pool, item: 'leaf' })
  expect((await family()).rounds[0].reward_context).toMatchObject({
    session,
    decoration_exit: 'later',
    cosmetic_choice_selected: 'leaf',
  })
})

const paperAttempt = () => ({
  observation_id: crypto.randomUUID(),
  date: '2026-04-12',
  prompt: 'A postcard from a tree',
  writing: { ...visit().optional_offline_writing, attempted: true },
  notes: '  Kept the opening line.  ',
})
const profileVersion = () => db.prepare('SELECT version FROM profiles').first<string>('version')

it('#30 C05 simultaneous identical paper saves and later retries keep one row and one revision', async () => {
  const paper = paperAttempt()
  const initial = await profileVersion()
  const send = () => call('parent/paper', paper)
  expect(await Promise.all([send(), send()])).toEqual([{ ok: true }, { ok: true }])
  const saved = await profileVersion()
  expect(saved).not.toEqual(initial)
  await call('parent/paper', Object.fromEntries(Object.entries(paper).reverse()))
  for (const change of [
    { notes: paper.notes.trim() },
    { writing: { ...paper.writing, attempted: false } },
    { date: '2026-04-13' },
    { prompt: 'Another tree' },
  ]) {
    const res = await request('parent/paper', { ...paper, ...change })
    expect(res.status).toBe(409)
    expect(await res.text()).toContain('different paper observation')
  }
  expect(await profileVersion()).toEqual(saved)
  expect((await family()).paper).toEqual([paper])
})

it('#30 C05 a paper save racing with another device acknowledges only the identical observation', async () => {
  const paper = paperAttempt()
  const run = Store.prototype.run
  const guard = vi.spyOn(Store.prototype, 'run')
  try {
    for (const [input, status] of [
      [paper, 200],
      [{ ...paper, observation_id: crypto.randomUUID(), notes: 'Changed' }, 409],
    ] as const) {
      let committed: string | null = null
      guard.mockImplementationOnce(async function (this: Store, p, ops) {
        await call('parent/paper', { ...paper, observation_id: input.observation_id })
        committed = await profileVersion()
        return run.call(this, p, ops)
      })
      const response = await request('parent/paper', input)
      expect(response.status).toBe(status)
      if (status === 409) expect(await response.text()).toContain('different paper observation')
      expect(await profileVersion()).toEqual(committed)
    }
    expect((await family()).paper?.map((p) => p.notes)).toEqual([paper.notes, paper.notes])
  } finally {
    guard.mockRestore()
  }
})

it('#30 C05 keeps separate paper attempts and legacy records across restore and rejects duplicate IDs', async () => {
  const paper = paperAttempt()
  const { observation_id, ...legacy } = paper
  const rows = [legacy, legacy, paper, { ...legacy, observation_id: crypto.randomUUID() }]
  expect((await request('parent/paper', { ...legacy, observation_id: 'not-an-id' })).status).toBe(400)
  for (const record of rows) await call('parent/paper', record)
  const backup = await call<Family>('parent/backup')
  expect(backup.paper).toEqual(rows)
  await restoreFile(backup)
  const restored = await profileVersion()
  await call('parent/paper', {
    ...paper,
    restore_id: (await family()).restore_id,
    observation_id: observation_id.toUpperCase(),
  })
  for (const repeated of [paper, { ...paper, observation_id: observation_id.toUpperCase(), notes: null }]) {
    for (const confirm of [false, true]) {
      const response = await request('parent/restore', {
        backup: { ...backup, paper: [...rows, repeated] },
        confirm,
        review: restored,
      })
      expect(response.status).toBe(400)
      expect(await response.text()).toContain('duplicate paper observation ID')
    }
  }
  expect(await profileVersion()).toEqual(restored)
  expect(await call('parent/backup')).toEqual(backup)
})

it('#30 #41 Keeps independent paper notes and grouped ideas intact through deletion and restore', async () => {
  const r = visit()
  for (const text of ['a bird imitates the beep', 'bird makes the microwave sound']) {
    r.raw_ideas.push({
      ...r.raw_ideas[0],
      idea_id: crypto.randomUUID(),
      created_order: r.raw_ideas.length + 1,
      text,
    })
    r.actions.push('idea_added')
  }
  r.stage = 'CHILD_COMPLETE'
  await save(r)
  const before = await family()
  const round = before.rounds[0]
  round.parent_semantic_duplicate_groups = [round.raw_ideas.map((i) => i.idea_id)]
  round.optional_offline_writing = {
    attempted: true,
    child_used_game_plan: true,
    adult_content_prompts_count: null,
    child_generated_plan_notes: 2,
    started_without_content_prompt: null,
  }
  await call('parent/observe', { round })
  const paper = {
    date: '2025-01-01',
    prompt: 'A postcard from a tree',
    writing: {
      ...round.optional_offline_writing,
      child_used_game_plan: false,
      adult_content_prompts_count: 0,
      started_without_content_prompt: true,
    },
    notes: null,
  }
  await call('parent/paper', paper)
  const backup = await call<Family>('parent/backup')
  expect(backup.rounds[0].distinct_idea_count).toBe(1)
  expect(backup.adventure).toEqual(before.adventure)
  await call('parent/delete', {
    confirm: true,
    mode: 'keep',
    round_id: round.round_id,
    revision: backup.rounds[0].revision,
  })
  expect((await family()).rounds).toHaveLength(0)
  await restoreFile(backup)
  const restored = await family()
  expect(restored.paper).toEqual([paper])
  expect(restored.rounds[0]).toMatchObject({
    raw_ideas: r.raw_ideas,
    optional_offline_writing: round.optional_offline_writing,
    parent_semantic_duplicate_groups: round.parent_semantic_duplicate_groups,
  })
  expect(restored.adventure).toEqual(before.adventure)
})

it.each(['on_device_speech', 'mixed'] as const)(
  '#45 T43 T45 restore rebuilds %s counts without changing fragments or historical input records',
  async (mode) => {
    const { addIdea } = await import('../src/child/gameplay')
    const r = newRound(g, g.prompts[0], 'idea_basket')
    r.stage = 'CHILD_COMPLETE'
    addIdea(r, ' blue  sale ', 'on_device_speech', 'speech_recognition_raw')
    addIdea(r, ' blue  sail ', 'on_device_speech', 'parent_transcription_correction')
    addIdea(r, ' blue  sail ', 'on_device_speech', 'child')
    if (mode === 'mixed') {
      addIdea(r, 'BLUE SAIL', 'child_typing', 'child')
      addIdea(r, 'sail the colour of the sky', 'parent_scribe_verbatim', 'child')
    }
    await save(r)
    if (mode === 'mixed') {
      const round = (await family()).rounds[0]
      round.parent_semantic_duplicate_groups = [[r.raw_ideas[2].idea_id, r.raw_ideas[4].idea_id]]
      await call('parent/observe', { round })
    }
    const backup = await call<Family>('parent/backup')
    const expected = backup.rounds[0]
    expect(expected).toMatchObject({
      raw_idea_count: mode === 'mixed' ? 3 : 1,
      automatic_exact_distinct_count: mode === 'mixed' ? 2 : 1,
      distinct_idea_count: 1,
      input_mode: mode,
    })
    const changed = structuredClone(backup)
    Object.assign(changed.rounds[0], {
      raw_idea_count: r.raw_ideas.length,
      automatic_exact_distinct_count: r.raw_ideas.length,
      distinct_idea_count: r.raw_ideas.length,
      input_mode: 'child_typing',
    })
    await restoreFile(changed)
    expect((await family()).rounds[0]).toEqual(expected)

    // Older files can identify the input route only at round level.
    const legacy = { ...structuredClone(backup), version: '1.0.0' }
    delete legacy.paper
    for (const fragment of legacy.rounds[0].raw_ideas) delete fragment.input_mode
    await restoreFile(legacy)
    expect((await family()).rounds[0]).toEqual(legacy.rounds[0])

    // Do not guess a route from wording if the only source information conflicts.
    const invalid = structuredClone(legacy)
    invalid.rounds[0].input_mode = 'child_typing'
    const contradictory = structuredClone(backup)
    contradictory.rounds[0].raw_ideas[0].input_mode = 'child_typing'
    for (const file of [invalid, contradictory]) {
      for (const confirm of [false, true])
        expect((await request('parent/restore', { backup: file, confirm })).status).toBe(400)
    }
    expect((await family()).rounds[0]).toEqual(legacy.rounds[0])
  },
)

it('#43 Preserves explicit consent and invalidated latencies separately through backup and restore', async () => {
  const settings = { ...(await family()).settings, timing_enabled: true }
  await updateSettings(settings)
  g = await call<Game>('game')
  const r = visit()
  r.timing.first_idea_latency_valid = true
  r.timing.first_idea_latency_ms = 2000
  r.selection = {
    ...r.selection,
    method: 'child_pick_any',
    selected_idea_ids: [r.raw_ideas[0].idea_id],
    timing_recorded: true,
    choice_latency_ms: 1200,
    choice_latency_valid: true,
  }
  r.stage = 'CHILD_COMPLETE'
  await save(r)
  const round = (await family()).rounds[0]
  round.timing.first_idea_latency_valid = false
  round.timing.notes = 'Interrupted'
  round.selection.choice_latency_valid = false
  await call('parent/observe', { round })
  const backup = await call<Family>('parent/backup')
  await restoreFile(backup)
  const restored = await family()
  expect(restored.settings.timing_enabled).toBe(true)
  expect(restored.rounds[0].timing).toEqual(round.timing)
  expect(restored.rounds[0].selection).toEqual(round.selection)
  expect(restored.adventure).toEqual(backup.adventure)
})

async function withSnapshots(test: (bucket: R2Bucket) => Promise<void>) {
  const bucket = (await mf.getR2Bucket('BACKUPS')) as unknown as R2Bucket
  env.BACKUPS = bucket
  try {
    await test(bucket)
  } finally {
    delete env.BACKUPS
    await sweep(bucket, true)
  }
}
it('C05 #44 private snapshots stay off until review and protect every operation with Parent Mode', async () => {
  for (const [path, body] of [
    ['snapshots', undefined],
    ['snapshot-preview', undefined],
    ['snapshot', {}],
    ['read-snapshot', {}],
    ['delete-snapshot', {}],
  ] as const) {
    expect((await request('parent/' + path, body)).status).toBe(404)
  }
  await withSnapshots(async (bucket) => {
    const preview = await snapshotRequest(30)
    expect((await bucket.list()).objects).toEqual([])
    expect((await request('parent/snapshot', { ...preview, confirm: false })).status).toBe(400)
    expect((await request('parent/snapshot', { ...preview, days: 1000 })).status).toBe(400)
    expect((await request('parent/snapshot', { days: 7, confirm: true })).status).toBe(400)
    const r = visit()
    await save(r)
    expect((await request('parent/snapshot', preview)).status).toBe(409)
    expect((await bucket.list()).objects).toEqual([])
    const create = await snapshotRequest(30)
    const { id } = await call<{ id: string }>('parent/snapshot', create)
    const read = await request('parent/read-snapshot', { id })
    expect(read.headers.get('cache-control')).toContain('no-store')
    const { reference } = (await read.json()) as StoredCopy
    for (const [path, body] of [
      ['snapshot-preview', undefined],
      ['snapshot', create],
      ['snapshots', undefined],
      ['read-snapshot', { id }],
      ['delete-snapshot', { id, confirm: true }],
      ['restore', { backup: reference, confirm: true }],
    ] as const) {
      expect((await request('parent/' + path, body, '')).status).toBe(403)
    }
    expect((await request('parent/snapshot', create)).status).toBe(409)
    const objects = (await bucket.list({ include: ['customMetadata', 'httpMetadata'] })).objects
    expect(objects).toHaveLength(1)
    expect(objects[0].key).toMatch(/^isle\/v1\/30\/[0-9a-f-]{36}$/)
    expect(objects[0].customMetadata).toEqual({ version: '1.1.0' })
    expect(objects[0].httpMetadata?.cacheControl).toContain('no-store')
    const listed = JSON.stringify(await call('parent/snapshots'))
    for (const secret of [token, 'Synthetic', g.profile_id, r.round_id, r.raw_ideas[0].text])
      expect(listed).not.toContain(secret)
  })
})
it('C05 #44 recover a deliberately deleted round only after a fresh review and reject a removed snapshot', async () => {
  await withSnapshots(async () => {
    const r = visit()
    await save(r)
    await call('decorate', { pool: 'flag_symbols_v1', item: 'leaf' })
    const original = await family()
    const { id } = await call<{ id: string }>('parent/snapshot', await snapshotRequest(90))
    const review = async () => (await call<StoredCopy>('parent/read-snapshot', { id })).reference
    const stale = await review()
    await call('parent/delete', {
      round_id: r.round_id,
      revision: original.rounds[0].revision,
      mode: 'rewind',
      confirm: true,
    })
    expect((await family()).rounds).toHaveLength(0)
    expect((await request('parent/restore', { backup: stale, confirm: true })).status).toBe(409)
    const ref = await review()
    expect(await call('parent/restore', { backup: ref, confirm: false })).toMatchObject({ rounds: 1 })
    expect((await family()).rounds).toHaveLength(0)
    await call('parent/restore', { backup: ref, confirm: true })
    const recovered = await family()
    expect(recovered).toEqual({ ...original, restore_id: expect.any(String) })
    expect((await request('parent/observe', { round: original.rounds[0] })).status).toBe(409)
    const next = await review()
    await call('parent/delete-snapshot', { id, confirm: true })
    expect((await request('parent/restore', { backup: next, confirm: true })).status).toBe(404)
    expect(await family()).toEqual(recovered)
  })
})
it('C05 #44 retention is enforced on reads, changed or malformed files never replace live data', async () => {
  await withSnapshots(async (bucket) => {
    await save(visit())
    const original = await family()
    const make = async (days: number) =>
      (await call<{ id: string }>('parent/snapshot', await snapshotRequest(days))).id
    const week = await make(7),
      month = await make(30)
    const { reference } = await call<StoredCopy>('parent/read-snapshot', { id: month })
    await bucket.put('isle/v1/' + month, 'broken')
    expect((await request('parent/restore', { backup: reference, confirm: true })).status).toBe(409)
    expect((await request('parent/read-snapshot', { id: month })).status).toBe(400)
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 8 * 86400000)
    try {
      await login()
      expect((await request('parent/read-snapshot', { id: week })).status).toBe(410)
      expect(await bucket.head('isle/v1/' + week)).toBeNull()
      expect(await bucket.head('isle/v1/' + month)).not.toBeNull()
    } finally {
      now.mockRestore()
    }
    expect(await family()).toEqual(original)
  })
})
it('C05 #44 compensate a concurrent save during upload and report uncertain cleanup before retry', async () => {
  await withSnapshots(async (bucket) => {
    const upload = await snapshotRequest()
    env.BACKUPS = {
      put: async (key: string, value: string, options: R2PutOptions) => {
        const saved = await bucket.put(key, value, options)
        await save(visit())
        return saved
      },
      delete: (key: string) => bucket.delete(key),
    } as unknown as R2Bucket
    expect((await request('parent/snapshot', upload)).status).toBe(409)
    expect((await bucket.list()).objects).toEqual([])
    env.BACKUPS = {
      put: async (key: string, value: string, options: R2PutOptions) => {
        await bucket.put(key, value, options)
        throw Error('Connection lost after save')
      },
      delete: async () => {
        throw Error('Network unavailable')
      },
    } as unknown as R2Bucket
    const unconfirmed = await request('parent/snapshot', await snapshotRequest())
    expect(unconfirmed.status).toBe(503)
    expect(await unconfirmed.text()).toContain('cleanup could not be confirmed')
    const [{ key }] = (await bucket.list()).objects
    const deletion = await request('parent/delete-snapshot', {
      id: key.slice('isle/v1/'.length),
      confirm: true,
    })
    expect(deletion.status).toBe(503)
    expect((await call<Family>('parent/backup')).rounds).toHaveLength(1)
    env.BACKUPS = bucket
    await call('parent/delete-all', { confirm: true })
    expect((await bucket.list()).objects).toEqual([])
    expect(await call('game')).toBeNull()
  })
})

it('C05 #44 a simultaneous family change cannot erase new records after snapshot cleanup', async () => {
  await withSnapshots(async (bucket) => {
    await call('parent/snapshot', await snapshotRequest())
    const concurrent = visit()
    env.BACKUPS = {
      list: (options: R2ListOptions) => bucket.list(options),
      delete: async (keys: string[]) => {
        await bucket.delete(keys)
        await save(concurrent)
      },
    } as unknown as R2Bucket
    const response = await request('parent/delete-all', { confirm: true })
    expect(response.status).toBe(409)
    expect(await response.text()).toContain('snapshots may already have been removed')
    expect((await bucket.list()).objects).toHaveLength(0)
    expect((await family()).rounds[0].round_id).toBe(concurrent.round_id)
  })
})

it('C02 a settings edit does not need a new revision for each child save or change topic approval', async () => {
  const { settings, settings_revision } = await family()
  expect(settings_revision).toBeTruthy()
  await save(visit())
  expect((await family()).settings_revision).toBe(settings_revision)
  expect(await call('game')).not.toHaveProperty('settings_revision')
  expect(await call('parent/backup')).not.toHaveProperty('settings_revision')
  const path = 'parent/settings'
  expect((await request(path, { settings })).status).toBe(409)
  expect(
    (await request(path, { settings_revision, settings: { ...settings, bank_reviewed: false } })).status,
  ).toBe(409)

  const { settings_revision: current } = await call<{ settings_revision: string }>(path, {
    settings_revision,
    bank_reviewed: false,
  })
  expect(current).not.toBe(settings_revision)
  expect((await call<Game>('game')).prompts).toHaveLength(0)
  expect((await request(path, { settings_revision, bank_reviewed: true })).status).toBe(409)
  expect((await request(path, { settings_revision, settings })).status).toBe(409)
  expect((await family()).settings).toEqual({ ...settings, bank_reviewed: false })
  const next = await call<{ settings_revision: string }>(path, {
    settings_revision: current,
    bank_reviewed: true,
  })
  expect((await family()).settings_revision).toBe(next.settings_revision)
  expect((await family()).settings).toEqual(settings)
})

it('C02 concurrent settings changes use one consistent profile and one successful write', async () => {
  const { settings, settings_revision } = await family()
  const requests = [
    { settings_revision, settings: { ...settings, pseudonym: 'Sea' } },
    { settings_revision, bank_reviewed: false },
  ]
  const results = await Promise.all(requests.map((edit) => request('parent/settings', edit)))
  expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  expect((await family()).settings).toEqual(
    results[0].ok ? requests[0].settings : { ...settings, bank_reviewed: false },
  )
  await call('parent/delete-all', { confirm: true })
  await login()
  await setup()
  expect((await family()).settings).toEqual(settings)
  expect((await request('parent/settings', requests[0])).status).toBe(409)
})

it('#45 resume keeps speech transcripts private and appends new words to the complete history', async () => {
  const { addIdea } = await import('../src/child/gameplay')
  const r = visit()
  r.raw_ideas = []
  r.actions = []
  addIdea(r, 'a seas hell', 'on_device_speech', 'speech_recognition_raw')
  addIdea(r, 'a seashell', 'on_device_speech', 'parent_transcription_correction')
  addIdea(r, 'a seashell', 'on_device_speech', 'child')
  r.revision = (await save(r)).revision
  // The original device can continue sending the full prefix until reload.
  addIdea(r, '  a sail  ', 'child_typing', 'child')
  await save(r)
  const resume = (await call<Game>('game')).resume!
  expect(resume.raw_ideas.map((i) => [i.provenance, i.text, i.created_order])).toEqual([
    ['child', 'a seashell', 1],
    ['child', '  a sail  ', 2],
  ])
  expect(JSON.stringify(resume)).not.toContain('a seas hell')
  const changed = structuredClone(resume)
  changed.raw_ideas[0].text = 'replacement'
  const attempt = (round: Round) => request('checkpoint', { round, request_id: crypto.randomUUID() })
  expect((await attempt(changed)).status).toBe(409)
  const duplicate = structuredClone(resume)
  addIdea(duplicate, 'copy', 'child_typing', 'child')
  duplicate.raw_ideas[2].idea_id = r.raw_ideas[0].idea_id
  expect((await attempt(duplicate)).status).toBe(409)
  addIdea(resume, 'three pair', 'on_device_speech', 'speech_recognition_raw')
  addIdea(resume, 'three pears', 'on_device_speech', 'child')
  resume.revision = (await save(resume)).revision
  // A second checkpoint from this tab includes only the newer transcript.
  await save(resume)
  const saved = (await family()).rounds[0]
  expect(saved.raw_ideas.slice(0, 4)).toEqual(r.raw_ideas)
  expect(saved.raw_ideas.slice(4)).toEqual(
    resume.raw_ideas.slice(2).map((i, k) => ({ ...i, created_order: k + 5 })),
  )
  expect(saved.raw_idea_count).toBe(3)
  expect(saved.input_mode).toBe('mixed')
  expect((await call<Game>('game')).resume!.raw_ideas.map((i) => i.text)).toEqual([
    'a seashell',
    '  a sail  ',
    'three pears',
  ])
})

it('C02 C03 C05 T41 T43 each restore invalidates old copies even at an identical revision', async () => {
  const request_id = crypto.randomUUID()
  await save(visit(), request_id)
  const backup = await call<Family>('parent/backup')
  const round = backup.rounds[0]
  const edit = { ...round, parent_observation: 'Unsaved tablet note' }
  const deletion = { round_id: round.round_id, mode: 'rewind', revision: round.revision, confirm: true }
  const attempts = [
    ['parent/observe', { round: edit }],
    ['parent/delete', deletion],
    ['parent/delete-all', { confirm: true }],
    [
      'parent/settings',
      { settings: backup.settings, settings_revision: (await family()).settings_revision },
    ],
    ['checkpoint', { round, request_id }],
    ['checkpoint', { round: visit(), request_id: crypto.randomUUID() }],
    ['decorate', { pool: 'flag_symbols_v1', item: 'leaf' }],
  ] as const
  let previous: string | undefined
  for (let i = 0; i < 2; i++) {
    await restoreFile(backup)
    const { restore_id } = await family()
    expect(restore_id).toEqual(expect.any(String))
    expect(restore_id).not.toBe(previous)
    const game = await call<Game>('game')
    expect(game.restore_id).toBe(restore_id)
    expect(game.resume?.revision).toBe(round.revision)
    for (const [path, data] of attempts) {
      expect((await request(path, { ...data, restore_id: previous })).status, path).toBe(409)
    }
    expect(await call('parent/backup')).toEqual(backup)
    // A fresh session can continue, retry, edit and delete without changing
    // the restore identifier or exporting it in a file.
    const job = { restore_id, round: game.resume, request_id: crypto.randomUUID() }
    const first = await call('checkpoint', job)
    expect(await call('checkpoint', job)).toEqual(first)
    const current = await family()
    expect(current.rounds[0].revision).toBe(round.revision + 1)
    expect(current.restore_id).toBe(restore_id)
    await call('parent/observe', {
      restore_id,
      round: { ...current.rounds[0], parent_observation: 'Fresh' },
    })
    const updated = await call<Family>('parent/backup')
    expect(updated).not.toHaveProperty('restore_id')
    expect(updated.rounds[0].parent_observation).toBe('Fresh')
    await call('parent/delete', { ...deletion, restore_id, revision: updated.rounds[0].revision })
    expect((await family()).rounds).toHaveLength(0)
    previous = restore_id
  }
})

it('C02 C05 a restore between the observation read and batch commit rejects the entire stale write', async () => {
  await save(visit())
  const backup = await call<Family>('parent/backup')
  const run = Store.prototype.run
  const guard = vi.spyOn(Store.prototype, 'run')
  guard.mockImplementationOnce(async function (this: Store, p, ops) {
    await restoreFile(backup)
    return run.call(this, p, ops)
  })
  try {
    const round = { ...backup.rounds[0], parent_observation: 'Concurrent edit' }
    expect((await request('parent/observe', { round })).status).toBe(409)
    expect(await call('parent/backup')).toEqual(backup)
    expect((await family()).restore_id).toEqual(expect.any(String))
  } finally {
    guard.mockRestore()
  }
})

it('C02 C03 C05 a checkpoint replay can acknowledge only its own restore generation', async () => {
  const round = visit()
  await save(round)
  const backup = await call<Family>('parent/backup')
  const id = crypto.randomUUID()
  const pending = structuredClone(backup.rounds[0])
  pending.actions.push('idea_added')
  pending.raw_ideas.push({
    idea_id: crypto.randomUUID(),
    created_order: 2,
    provenance: 'child',
    text: 'old paper sail',
  })
  await save(pending, id)
  const store = new Store(db)
  const original = (await store.profile())!
  const receipt = await store.receipt(original, round.round_id, id)
  expect(receipt?.revision).toBe(pending.revision + 1)

  // A restore wins just as an offline tab retries a lost acknowledgement.
  // Receipt IDs are omitted from backups; the older copy has no second idea.
  const read = Store.prototype.receipt
  const pause = vi.spyOn(Store.prototype, 'receipt').mockImplementationOnce(async function (
    this: Store,
    ...args
  ) {
    await restoreFile(backup)
    return read.apply(this, args)
  })
  try {
    expect((await request('checkpoint', { round: pending, request_id: id })).status).toBe(409)
    expect(await call('parent/backup')).toEqual(backup)
  } finally {
    pause.mockRestore()
  }

  // Even if the replacement processes the very same id, its receipt does
  // not belong to the previously captured profile.
  const current = (await store.profile())!
  const { restore_id } = await family()
  const currentJob = { round: backup.rounds[0], request_id: id, restore_id }
  const ack = await call('checkpoint', currentJob)
  await expect(store.receipt(original, round.round_id, id)).rejects.toMatchObject({ status: 409 })
  expect((await store.receipt(current, round.round_id, id))?.revision).toBe(receipt?.revision)
  expect(await call('checkpoint', currentJob)).toEqual(ack)
  expect((await family()).rounds[0].raw_ideas).toEqual(backup.rounds[0].raw_ideas)
})
