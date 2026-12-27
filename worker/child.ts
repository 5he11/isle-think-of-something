import { z } from 'zod'
import {
  emptyObservation,
  defaultSettings,
  roundSchema,
  updateRound,
  CAUTION,
  type Round,
  type Idea,
  type Game,
} from '../src/domain/types'

import { supportFor } from '../src/parent/adaptation'
import { choose, explore, type RewardEvent } from '../src/adventure'
import rules from '../src/content/milestones.json'
import { type Profile, Store, conflict, json, restoreId } from './repository'
import { Failure, requireThat } from './access'

type Context = Round['reward_context']
export const terminal = (r: Round) => ['CHILD_COMPLETE', 'STOPPED', 'SKIPPED'].includes(r.stage)
function visible(p: Profile) {
  return p.settings.island_visible && p.settings.reward_system_enabled
    ? {
        ...p.adventure,
        unique_eligible_visit_count: 0,
        last_committed_reward_event_id: null,
        seen_notifications: [],
      }
    : null
}
function context(p: Profile): Context {
  const chapter = p.adventure.current_chapter
  return {
    reward_schema_version: '1.0.0',
    reward_rules_version: rules.reward_rules_version,
    reward_system_enabled: p.settings.reward_system_enabled,
    adventure_chapter_before: chapter,
    adventure_chapter_after: chapter,
    eligible_participation_event: false,
    reward_event_ids: [],
    milestone_unlocked_this_round: [],
    badge_events: [],
    cosmetic_choice_offered: null,
    cosmetic_choice_selected: null,
    child_opened_reward_screen: false,
    continued_voluntarily_after_reward: null,
    reward_related_parent_observation: null,
  }
}
// Adult annotations are never taken from a child checkpoint. Reapply saved
// annotations separately, and redact them from the resumable round.
function annotations(r: Round, base: Round | null) {
  r.observation = base?.observation ?? emptyObservation
  r.parent_observation = base?.parent_observation ?? null
  r.parent_semantic_duplicate_groups = base?.parent_semantic_duplicate_groups ?? []
  r.export_history = base?.export_history ?? []
  r.chatgpt_submission = base?.chatgpt_submission ?? {
    status: 'not_submitted',
    method: null,
    submitted_by_parent: false,
  }
  r.optional_offline_writing = base?.optional_offline_writing ?? {
    attempted: null,
    started_without_content_prompt: null,
    adult_content_prompts_count: null,
    child_used_game_plan: null,
    child_generated_plan_notes: null,
  }
  r.assistance.adult_content_ideas_given = base?.assistance.adult_content_ideas_given ?? null
  r.assistance.adult_strategy_reminders = base?.assistance.adult_strategy_reminders ?? null
  if (r.transfer_metrics) {
    r.transfer_metrics.completed_without_adult_content_help =
      base?.transfer_metrics?.completed_without_adult_content_help ?? null
    r.transfer_metrics.attempted = base?.transfer_metrics?.attempted ?? null
  }
  delete r.timing.notes
  if (base?.timing.notes) r.timing.notes = base.timing.notes
  r.interpretation_caution =
    CAUTION +
    ' This is one observational round. Do not infer diagnosis, intelligence, creativity level or improvement from one record.'
}
// Never block saving a child's words when an adult withdraws consent on
// another device. Discard new timing, retaining only previously confirmed data.
function withoutTiming(round: Round, previous?: Round | null) {
  round.timing = previous
    ? structuredClone(previous.timing)
    : {
        enabled: false,
        round_started_at: null,
        round_finished_at: null,
        pause_intervals: [],
        first_idea_latency_ms: null,
        first_idea_latency_valid: null,
        selection_started_at: null,
      }
  round.selection.choice_latency_ms = previous?.selection.choice_latency_ms ?? null
  round.selection.choice_latency_valid = previous?.selection.choice_latency_valid ?? null
  round.selection.timing_recorded = previous?.selection.timing_recorded ?? false
  if (!round.timing.enabled && !round.missing_data.includes('Timing off'))
    round.missing_data.push('Timing off')
}
function privateTranscript(idea: Idea) {
  return (
    idea.provenance === 'speech_recognition_raw' || idea.provenance === 'parent_transcription_correction'
  )
}

// The original tab still has the transcripts it submitted. A resumed tab has
// only the visible ideas, plus any new transcripts it confirmed since resuming.
// Match the immutable prefix by ID and restore omitted entries from D1.
function mergeIdeas(previous: Idea[], incoming: Idea[]) {
  let pos = 0
  for (const stored of previous) {
    const sent = incoming[pos]
    if (privateTranscript(stored) && sent?.idea_id !== stored.idea_id) continue
    conflict(sent && json(stored) === json({ ...sent, created_order: stored.created_order }))
    pos++
  }
  if (pos === previous.length) return incoming
  const known = new Set(previous.map((i) => i.idea_id))
  const added = incoming.slice(pos).map((idea, i) => {
    conflict(!known.has(idea.idea_id))
    return { ...idea, created_order: previous.length + i + 1 }
  })
  return [...previous, ...added]
}

export async function game(store: Store, p: Profile): Promise<Game> {
  const [history, resume, custom, seen, builtins, claims] = await Promise.all([
    store.instructionalHistory(p.id),
    store.current(p.id),
    store.prompts(p.id, true),
    store.seen(p.id),
    p.settings.bank_reviewed ? import('./catalogue').then((m) => m.reviewedBank) : [],
    store.query('SELECT prompt FROM probe_reservations WHERE profile=?', p.id).raw<[string]>(),
    store.repair(p),
  ])
  await store.same(p)
  const settings = p.settings
  const support: Game['support'] = {}
  for (const genre of ['story', 'opinion', 'description'] as const)
    for (const mode of ['idea_basket', 'context_bridge', 'change_lab'] as const) {
      const key = genre + ':' + mode
      support[key] = supportFor(
        // supportFor reads just the instructional projection. The projection
        // is checked against the full-record implementation in Worker tests.
        history as Round[],
        genre,
        mode,
        settings.overrides[key],
        settings.inaccessible_threshold,
      ).level
    }
  if (resume && !terminal(resume)) {
    annotations(resume, null)
    resume.raw_ideas = resume.raw_ideas
      .filter((i) => !privateTranscript(i))
      .map((idea, i) => ({ ...idea, created_order: i + 1 }))
    if (!settings.timing_enabled) withoutTiming(resume)
    resume.reward_context = context(p)
    if (!visible(p)) {
      resume.reward_context.adventure_chapter_before = 'harbour'
      resume.reward_context.adventure_chapter_after = 'harbour'
    }
  }
  return {
    profile_id: p.id,
    restore_id: restoreId(p),
    settings: {
      ...settings,
      display_name: '',
      pseudonym: defaultSettings.pseudonym,
      backup_reminder: false,
      overrides: {},
      inaccessible_threshold: defaultSettings.inaccessible_threshold,
    },
    prompts: [
      ...builtins,
      ...custom.map((t) => ({
        ...t,
        author_source: 'parent',
        tags: ['family'],
      })),
    ].filter((t) => settings.transfer_enabled || t.training_or_probe !== 'transfer_probe'),
    seen: [...seen, ...claims.map(([id]) => id)],
    fixed_support: Object.keys(settings.overrides),
    adventure: visible(p),
    support,
    resume: resume && !terminal(resume) ? updateRound(resume) : null,
  }
}
function result(p: Profile, r: Round, revision: number) {
  const c = r.reward_context
  const offer =
    visible(p) &&
    p.settings.reward_notifications_enabled &&
    r.stage === 'CHILD_COMPLETE' &&
    !r.skips.round_stopped_early &&
    !c.child_opened_reward_screen &&
    c.milestone_unlocked_this_round.some((id) => !p.adventure.seen_notifications.includes(id))
      ? c.cosmetic_choice_offered
      : null
  const badge = !!(
    visible(p) &&
    p.settings.reward_notifications_enabled &&
    r.stage === 'CHILD_COMPLETE' &&
    !r.skips.round_stopped_early &&
    c.badge_events.length
  )
  return { revision, adventure: visible(p), offer, badge }
}
async function acknowledgement(store: Store, profile: string, roundId: string, requestId: string) {
  const revision = await store
    .query('SELECT revision FROM checkpoints WHERE id=? AND round_id=?', requestId, roundId)
    .first<number>('revision')
  if (revision == null) return null
  const [current, saved] = await Promise.all([store.profile(), store.round(profile, roundId)])
  conflict(current?.id === profile && saved)
  return result(current, saved, revision)
}
async function validateTopic(store: Store, p: Profile, r: Round) {
  const builtin = p.settings.bank_reviewed
    ? (await import('./catalogue')).reviewedById.get(r.prompt_id)
    : undefined
  const entry = builtin ?? (await store.customPrompt(p.id, r.prompt_id))
  requireThat(
    entry &&
      entry.review_status === 'approved' &&
      (p.settings.transfer_enabled || entry.training_or_probe !== 'transfer_probe') &&
      entry.prompt_version === r.prompt_version &&
      entry.prompt_text === r.prompt_text &&
      entry.genre === r.genre &&
      entry.training_or_probe === r.training_or_probe &&
      entry.mode_compatibility.some((m) => m === r.mode),
    409,
    'Please check this topic with a parent.',
  )
}
function reservation(store: Store, p: Profile, prompt: string) {
  return store
    .query('SELECT round_id FROM probe_reservations WHERE profile=? AND prompt=?', p.id, prompt)
    .first<string>('round_id')
}
// A device must hold the claim before showing an unseen topic. A cancelled
// request can only remove its own claim, never an exposure or another child's work.
export async function reserve(store: Store, p: Profile, data: unknown) {
  const { round: r, cancel } = z.object({ round: roundSchema, cancel: z.boolean() }).parse(data)
  requireThat(
    r.profile_id === p.id && r.training_or_probe === 'transfer_probe' && !r.actions.length && !r.revision,
  )
  if (cancel) {
    await store
      .query(
        'DELETE FROM probe_reservations WHERE profile=? AND prompt=? AND round_id=?',
        p.id,
        r.prompt_id,
        r.round_id,
      )
      .run()
    return { ok: true }
  }
  await validateTopic(store, p, r)
  conflict(
    !(await store.query('SELECT 1 FROM exposure WHERE profile=? AND prompt=?', p.id, r.prompt_id).first()),
  )
  const owner = await reservation(store, p, r.prompt_id)
  if (owner) conflict(owner === r.round_id)
  else
    await store.run(p, [
      store.query('INSERT INTO probe_reservations VALUES(?,?,?)', p.id, r.prompt_id, r.round_id),
    ])
  return { ok: true }
}
export async function checkpoint(store: Store, p: Profile, data: unknown) {
  const { round: r, request_id } = z.object({ round: roundSchema, request_id: z.uuid() }).parse(data)
  requireThat(p.id === r.profile_id, 409, 'Profile changed. Please check the saved copy.')
  const old = await store.round(p.id, r.round_id)
  if (old) {
    const replay = await acknowledgement(store, p.id, r.round_id, request_id)
    if (replay) return replay
  }
  conflict((old?.revision ?? 0) === r.revision)
  const ops: D1PreparedStatement[] = []
  if (old) {
    conflict(!terminal(old) || r.stage === 'STOPPED')
    conflict(
      old.prompt_id === r.prompt_id &&
        old.prompt_version === r.prompt_version &&
        old.prompt_text === r.prompt_text &&
        old.mode === r.mode &&
        old.genre === r.genre &&
        old.training_or_probe === r.training_or_probe &&
        old.local_date === r.local_date,
    )
    conflict(old.actions.every((a, i) => r.actions[i] === a))
    r.raw_ideas = mergeIdeas(old.raw_ideas, r.raw_ideas)
    r.prompt_seen_before = old.prompt_seen_before
  } else {
    conflict(!(await store.query('SELECT id FROM deleted WHERE id=?', r.round_id).first()))
    await validateTopic(store, p, r)
    if (r.training_or_probe === 'transfer_probe') {
      const owner = await reservation(store, p, r.prompt_id)
      conflict(!owner || owner === r.round_id)
      if (owner)
        ops.push(
          store.query('DELETE FROM probe_reservations WHERE profile=? AND round_id=?', p.id, r.round_id),
        )
    }
    r.prompt_seen_before = !!(await store
      .query('SELECT 1 FROM exposure WHERE profile=? AND prompt=?', p.id, r.prompt_id)
      .first())
    if (r.training_or_probe === 'transfer_probe' && r.prompt_seen_before) {
      const replay = await acknowledgement(store, p.id, r.round_id, request_id)
      if (replay) return replay
      conflict(false)
    }
    if (!r.prompt_seen_before) ops.push(store.query('INSERT INTO exposure VALUES(?,?)', p.id, r.prompt_id))
  }
  if (!p.settings.timing_enabled || (old && (!old.timing.enabled || !r.timing.enabled)))
    withoutTiming(r, old)
  if (old?.timing.first_idea_latency_valid === false) r.timing.first_idea_latency_valid = false
  if (old?.selection.choice_latency_valid === false) r.selection.choice_latency_valid = false
  annotations(r, old)
  const session = r.reward_context.session
  const c = (r.reward_context = old?.reward_context ?? context(p))
  if (!old && session) {
    const showing = !!visible(p)
    c.session = {
      ...session,
      visible: showing,
      notifications: showing && p.settings.reward_notifications_enabled,
      opened_island: showing && session.opened_island,
      followed_reveal: showing && session.followed_reveal,
    }
  }
  if (old?.stage === 'CHILD_COMPLETE' && r.stage === 'STOPPED' && c.child_opened_reward_screen)
    c.decoration_exit = 'stop'
  const events: RewardEvent[] = []
  if (p.settings.reward_system_enabled && (p.settings.island_visible || p.settings.record_hidden)) {
    for (const intentional_action of r.actions.slice(old?.actions.length ?? 0)) {
      const delta = explore(
        p.adventure,
        {
          round_id: r.round_id,
          prompt_seen: true,
          intentional_action,
          genre: r.genre,
          training_or_probe: r.training_or_probe,
        },
        c.reward_event_ids,
      )
      p.adventure = delta.state
      for (const e of delta.events) {
        events.push(e)
        c.reward_event_ids.push(e.reward_event_id)
        if (e.event_type === 'explorer_visit') c.eligible_participation_event = true
        if (e.event_type === 'milestone_unlocked') c.milestone_unlocked_this_round.push(e.event_key)
        if (e.event_type === 'badge_awarded') c.badge_events.push(e.event_key)
        if (e.event_type === 'cosmetic_choice_offered') c.cosmetic_choice_offered = e.payload.pool!
      }
    }
  }
  c.adventure_chapter_after = p.adventure.current_chapter
  r.revision++
  try {
    await store.run(p, [
      ...ops,
      store.save(updateRound(r)),
      ...store.bulk(p.id, 'events', events),
      store.update(p),
      store.query('INSERT INTO checkpoints VALUES(?,?,?)', request_id, r.round_id, r.revision),
    ])
  } catch (error) {
    if (!(error instanceof Failure && error.status === 409)) throw error
    // Another instance may have just committed this identical request.
    const replay = await acknowledgement(store, p.id, r.round_id, request_id)
    if (replay) return replay
    throw error
  }
  return result(p, r, r.revision)
}
export async function reveal(store: Store, p: Profile, data: unknown) {
  const { round_id, pool } = z.object({ round_id: z.uuid(), pool: z.string() }).parse(data)
  const r = await store.round(p.id, round_id)
  if (
    !visible(p) ||
    !p.settings.reward_notifications_enabled ||
    !r ||
    r.stage !== 'CHILD_COMPLETE' ||
    result(p, r, r.revision).offer !== pool
  )
    return { ok: false }
  const c = r.reward_context
  c.child_opened_reward_screen = true
  p.adventure.seen_notifications = [
    ...new Set([...p.adventure.seen_notifications, ...c.milestone_unlocked_this_round]),
  ]
  await store.run(p, [store.update(p), store.save(r)])
  return { ok: true }
}
export async function decorate(store: Store, p: Profile, data: unknown) {
  const { pool, item, exit, round_id } = z
    .object({
      pool: z.string(),
      item: z.string().nullable(),
      exit: z.enum(['later', 'skip', 'stop']).optional(),
      round_id: z.uuid().optional(),
    })
    .parse(data)
  requireThat(visible(p) && p.adventure.offered_pools.includes(pool), 403)
  const offer = await store.offer(p.id, pool)
  requireThat(offer)
  if (!item) {
    if (exit && round_id === offer.round_id) {
      const r = await store.round(p.id, round_id)
      if (r?.reward_context.child_opened_reward_screen && !r.reward_context.decoration_exit) {
        r.reward_context.decoration_exit = exit
        await store.run(p, [store.save(r)])
      }
    }
    return visible(p)
  }
  const change = choose(p.adventure, offer, item, crypto.randomUUID())
  requireThat(change)
  if (
    json(change.state.cosmetic_equipped) === json(p.adventure.cosmetic_equipped) &&
    !p.adventure.deferred_cosmetic_choices.includes(pool)
  )
    return visible(p)
  p.adventure = change.state
  const r = await store.round(p.id, offer.round_id)
  if (r) {
    r.reward_context.cosmetic_choice_selected = item
    r.reward_context.reward_event_ids.push(change.selection.reward_event_id)
  }
  await store.run(p, [
    store.update(p),
    ...store.bulk(p.id, 'events', [change.selection]),
    ...(r ? [store.save(r)] : []),
  ])
  return visible(p)
}
