import { z } from 'zod'
import {
  adventureSchema,
  eventSchema,
  rebuild,
  type AdventureState,
  type RewardEvent,
} from '../src/adventure'
import type { Prompt } from '../src/content/prompts'
import { roundSchema, settingsSchema, type Round, type Settings } from '../src/domain/types'
import { Failure, requireThat } from './access'

export type Profile = {
  id: string
  version: string
  settings: Settings
  adventure: AdventureState
}
export const paperSchema = z.object({
  observation_id: z.uuid().optional(),
  date: z.iso.date(),
  prompt: z.string().max(1000),
  writing: roundSchema.shape.optional_offline_writing,
  notes: z.string().max(8000).nullable(),
})
export type Paper = z.infer<typeof paperSchema>
export function conflict(ok: unknown): asserts ok {
  requireThat(
    ok,
    409,
    'This record has changed on another device. Keep this tab open and review the saved copy in Parent Mode.',
  )
}
// Original profiles have a single write UUID. A replacement gets a second,
// stable UUID so an old device cannot reuse a restored round's revision.
// Only the write UUID rotates on ordinary commits. Neither belongs in a backup.
export function restoreId(p: Profile): string | undefined {
  return p.version.split(':')[1]
}
export function sameRestore(p: Profile, input: unknown) {
  const { restore_id } = z.object({ restore_id: z.uuid().optional() }).parse(input)
  return restore_id === restoreId(p)
}
export const json = JSON.stringify
export const pageSize = 40
export class Store {
  constructor(readonly db: D1Database) {}
  query(sql: string, ...args: (number | string)[]) {
    return this.db.prepare(sql).bind(...args)
  }
  private decodeProfile(p: Record<'id' | 'version' | 'settings' | 'adventure', string>): Profile {
    return {
      id: p.id,
      version: p.version,
      settings: settingsSchema.parse(JSON.parse(p.settings)),
      adventure: adventureSchema.parse(JSON.parse(p.adventure)),
    }
  }
  async profile(): Promise<Profile | null> {
    const row = await this.db
      .prepare('SELECT id,version,settings,adventure FROM profiles')
      .first<Record<'id' | 'version' | 'settings' | 'adventure', string>>()
    return row ? this.decodeProfile(row) : null
  }
  async receipt(expected: Profile, roundId: string, requestId: string) {
    // All three records belong to one database snapshot. A replay must never
    // acknowledge a receipt from before restoration using the replacement round.
    const row = await this.query(
      `SELECT p.id,p.version,p.settings,p.adventure,r.record,c.revision
       FROM checkpoints c JOIN rounds r ON r.id=c.round_id JOIN profiles p ON p.id=r.profile
       WHERE c.id=? AND r.id=? AND p.id=?`,
      requestId,
      roundId,
      expected.id,
    ).first<Record<'id' | 'version' | 'settings' | 'adventure' | 'record', string> & { revision: number }>()
    if (!row) return null
    const profile = this.decodeProfile(row)
    conflict(restoreId(profile) === restoreId(expected))
    return { profile, round: roundSchema.parse(JSON.parse(row.record)), revision: row.revision }
  }
  async same(p: Profile) {
    conflict(
      p.version === (await this.query('SELECT version FROM profiles WHERE id=?', p.id).first('version')),
    )
  }
  async run(expected: Profile | null, statements: D1PreparedStatement[], options?: { restoring: true }) {
    const guard = expected
      ? this.query(
          'INSERT OR REPLACE INTO transaction_guard VALUES(EXISTS(SELECT 1 FROM profiles WHERE id=? AND version=?))',
          expected.id,
          expected.version,
        )
      : this.db.prepare(
          'INSERT OR REPLACE INTO transaction_guard VALUES(NOT EXISTS(SELECT 1 FROM profiles))',
        )
    try {
      const restored = options?.restoring ? crypto.randomUUID() : expected && restoreId(expected)
      const version = crypto.randomUUID() + (restored ? ':' + restored : '')
      await this.db.batch([guard, ...statements, this.query('UPDATE profiles SET version=?', version)])
      if (expected) expected.version = version
    } catch (e) {
      if (e instanceof Error && /CHECK constraint failed: ok|UNIQUE constraint failed/i.test(e.message))
        throw new Failure(409, 'This record already changed. Review the latest saved copy before retrying.')
      throw e
    }
  }
  create(id: string, settings: Settings, adventure: AdventureState) {
    return this.query(
      "INSERT INTO profiles(id,settings,adventure,version) VALUES(?,?,?,'')",
      id,
      json(settings),
      json(adventure),
    )
  }
  update(p: Profile) {
    return this.query(
      'UPDATE profiles SET settings=?,adventure=? WHERE id=?',
      json(p.settings),
      json(p.adventure),
      p.id,
    )
  }
  async round(profile: string, id: string) {
    const row = await this.query(
      'SELECT record FROM rounds WHERE profile=? AND id=?',
      profile,
      id,
    ).first<string>('record')
    return row ? roundSchema.parse(JSON.parse(row)) : null
  }
  async records<T>(schema: z.ZodType<T>, sql: string, ...args: (string | number)[]) {
    const rows = await this.query(sql, ...args).raw<[string]>()
    return rows.map(([record]) => schema.parse(JSON.parse(record)))
  }
  // Project only fields that affect support. Do not fetch fragments,
  // parent notes, timing or adventure from historical rounds on this route.
  async instructionalHistory(profile: string) {
    const rows = await this.query(
      `SELECT json_extract(record,'$.genre'),json_extract(record,'$.mode'),
        json_extract(record,'$.training_or_probe'),
        json_extract(record,'$.raw_idea_count'),
        json_extract(record,'$.ideas_before_first_requested_cue'),
        json_extract(record,'$.assistance.child_requested_hint_count'),
        json_extract(record,'$.assistance.adult_content_ideas_given'),
        json_extract(record,'$.observation.inaccessible')
       FROM rounds WHERE profile=?
        AND json_extract(record,'$.observation.assessed')=1
        AND json_extract(record,'$.stage')='CHILD_COMPLETE'
        AND json_extract(record,'$.training_or_probe')!='transfer_probe'
        AND NOT json_extract(record,'$.observation.invalid')
        AND NOT coalesce(json_extract(record,'$.observation.interrupted'),0)
        AND NOT coalesce(json_extract(record,'$.observation.distress'),0)
        AND NOT json_extract(record,'$.skips.prompt_skipped')
        AND NOT json_extract(record,'$.skips.round_stopped_early')
       ORDER BY rowid`,
      profile,
    ).raw<
      [
        Round['genre'],
        Round['mode'],
        Round['training_or_probe'],
        number,
        number | null,
        number,
        number | null,
        number | null,
      ]
    >()
    return rows.map(
      ([
        genre,
        mode,
        training_or_probe,
        raw_idea_count,
        ideas_before_first_requested_cue,
        child_requested_hint_count,
        adult_content_ideas_given,
        inaccessible,
      ]) => ({
        genre,
        mode,
        training_or_probe,
        raw_idea_count,
        ideas_before_first_requested_cue,
        assistance: { child_requested_hint_count, adult_content_ideas_given },
        stage: 'CHILD_COMPLETE' as const,
        skips: { prompt_skipped: false, round_stopped_early: false },
        observation: {
          assessed: true,
          invalid: false,
          inaccessible: inaccessible === null ? null : !!inaccessible,
        },
      }),
    )
  }
  async current(profile: string) {
    // Only the newest record can resume. Never open older work after Stop.
    const latest = await this.query(
      `SELECT CASE WHEN json_extract(record,'$.stage') NOT IN
      ('CHILD_COMPLETE','SKIPPED','STOPPED') THEN record END AS active
      FROM rounds WHERE profile=? ORDER BY rowid DESC LIMIT 1`,
      profile,
    ).first<string>('active')
    return latest ? roundSchema.parse(JSON.parse(latest)) : null
  }
  rounds(profile: string, page?: number) {
    return page == null
      ? this.records(roundSchema, 'SELECT record FROM rounds WHERE profile=? ORDER BY rowid ASC', profile)
      : this.records(
          roundSchema,
          'SELECT record FROM rounds WHERE profile=? ORDER BY rowid DESC LIMIT ? OFFSET ?',
          profile,
          pageSize + 1,
          page * pageSize,
        )
  }
  save(r: Round) {
    return this.query(
      'INSERT INTO rounds VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record',
      r.round_id,
      r.profile_id,
      json(roundSchema.parse(r)),
    )
  }
  async prompts(profile: string, latestOnly = false): Promise<Prompt[]> {
    // Filter by status only after selecting the latest version. A disabled
    // revision must hide its previously approved predecessor.
    const rows = await this.query(
      latestOnly
        ? `SELECT record FROM prompts WHERE rowid IN
      (SELECT max(rowid) FROM prompts WHERE profile=? GROUP BY json_extract(record,'$.prompt_id'))
      AND json_extract(record,'$.review_status')='approved' ORDER BY rowid`
        : 'SELECT record FROM prompts WHERE profile=? ORDER BY rowid',
      profile,
    ).raw<[string]>()
    if (!rows.length) return []
    const { promptSchema } = await import('../src/content/prompts')
    return rows.map(([value]) => promptSchema.parse(JSON.parse(value)))
  }
  async customPrompt(profile: string, id: string) {
    const row = await this.query(
      "SELECT record FROM prompts WHERE profile=? AND json_extract(record,'$.prompt_id')=? ORDER BY rowid DESC LIMIT 1",
      profile,
      id,
    ).first<string>('record')
    if (!row) return null
    const { promptSchema } = await import('../src/content/prompts')
    return promptSchema.parse(JSON.parse(row))
  }
  paper(profile: string) {
    return this.records(paperSchema, 'SELECT record FROM paper WHERE profile=? ORDER BY rowid', profile)
  }
  async ids(sql: string, profile: string) {
    return (await this.query(sql, profile).raw<[string]>()).map((r) => r[0])
  }
  seen(profile: string) {
    return this.ids('SELECT prompt FROM exposure WHERE profile=?', profile)
  }
  deleted(profile: string) {
    return this.ids('SELECT id FROM deleted WHERE profile=?', profile)
  }
  events(profile: string) {
    return this.records(
      eventSchema,
      'SELECT record FROM reward_events WHERE profile=? ORDER BY rowid',
      profile,
    )
  }
  async offer(profile: string, pool: string) {
    const row = await this.query(
      `SELECT record FROM reward_events WHERE profile=? AND kind='cosmetic_choice_offered'
       AND json_extract(record,'$.payload.pool')=? ORDER BY rowid DESC LIMIT 1`,
      profile,
      pool,
    ).first<string>('record')
    return row ? eventSchema.parse(JSON.parse(row)) : null
  }
  // On startup use the indexed event count, exact unlock keys and latest
  // event ID. Replaying the entire validated log is reserved for recovery.
  async repair(p: Profile) {
    const summary = await this.query(
      `SELECT
       (SELECT count(*) FROM reward_events WHERE profile=?1 AND kind='explorer_visit') AS visits,
       (SELECT id FROM reward_events WHERE profile=?1 ORDER BY rowid DESC LIMIT 1) AS last,
       (SELECT json_group_array(id) FROM (SELECT id FROM reward_events WHERE profile=?1 AND kind='milestone_unlocked' ORDER BY rowid)) AS milestones,
       (SELECT json_group_array(pool) FROM (
         SELECT json_extract(record,'$.payload.pool') AS pool FROM reward_events
         WHERE profile=?1 AND kind='cosmetic_choice_offered' GROUP BY pool ORDER BY min(rowid)
       )) AS offers,
       (SELECT json_group_array(id) FROM (SELECT id FROM reward_events WHERE profile=?1 AND kind='badge_awarded' ORDER BY rowid)) AS badges`,
      p.id,
    ).first<{
      visits: number
      last: string | null
      milestones: string
      badges: string
      offers: string
    }>()
    const state = p.adventure
    if (
      summary &&
      summary.visits === state.unique_eligible_visit_count &&
      summary.last === state.last_committed_reward_event_id &&
      summary.milestones === json(state.unlocked_milestone_ids.map((id) => 'milestone_unlocked:' + id)) &&
      summary.offers === json(state.offered_pools) &&
      summary.badges === json(state.badge_ids.map((id) => 'badge_awarded:' + id))
    )
      return false
    p.adventure = rebuild(state, await this.events(p.id))
    await this.run(p, [this.update(p)])
    return true
  }
  // D1 Free has a statement budget per request. Bind arrays in chunks, keeping
  // each value well below the single-value limit. Restore uses one atomic batch.
  bulk(
    profile: string,
    kind: 'rounds' | 'events' | 'prompts' | 'paper' | 'exposure' | 'deleted',
    rows: (Round | RewardEvent | Prompt | Paper | string)[],
  ) {
    const sql = {
      rounds: "INSERT INTO rounds SELECT json_extract(value,'$.round_id'),?,value FROM json_each(?)",
      events:
        "INSERT INTO reward_events SELECT json_extract(value,'$.reward_event_id'),?,json_extract(value,'$.round_id'),json_extract(value,'$.event_type'),value FROM json_each(?)",
      prompts: 'INSERT INTO prompts SELECT ?,value FROM json_each(?)',
      paper: 'INSERT INTO paper SELECT ?,value FROM json_each(?)',
      exposure: 'INSERT INTO exposure SELECT ?,value FROM json_each(?)',
      deleted: 'INSERT INTO deleted SELECT value,? FROM json_each(?)',
    }[kind]
    const queries: D1PreparedStatement[] = []
    let chunk: string[] = [],
      size = 0
    function flush(store: Store) {
      if (chunk.length) queries.push(store.query(sql, profile, '[' + chunk.join(',') + ']'))
      chunk = []
      size = 0
    }
    const encoder = new TextEncoder()
    for (const row of rows) {
      const str = json(row)
      const length = encoder.encode(str).length + 1
      if (size + length > 1_400_000) flush(this)
      requireThat(length < 1_900_000, 413, 'One record is too large.')
      chunk.push(str)
      size += length
    }
    flush(this)
    return queries
  }
}
