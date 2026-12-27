import { z } from 'zod'
import { roundSchema, settingsSchema, updateRound, type Round } from '../src/domain/types'
import { adventureSchema, eventSchema, poolFor, rebuild } from '../src/adventure'
import { promptSchema, bank, type Prompt } from '../src/content/prompts'
import catalogue from '../src/content/cosmetics.json'
import rules from '../src/content/milestones.json'
import { type Profile, Store, paperSchema, json } from './repository'
import { requireThat } from './access'
import archivedTopics from './backup-topics-v1.json'
import { version } from './family'

// Pin original built-in wording for restore only. These rows validate historical
// evidence. They cannot appear in a new round or replace a custom prompt.
const originalTopics = Object.entries(archivedTopics).flatMap(([pool, topics]) =>
  Object.entries(topics).map(([prompt_id, prompt_text]) => ({
    prompt_id,
    prompt_text,
    prompt_version: '1.0.0',
    genre: prompt_id.split('_')[0],
    training_or_probe: pool,
  })),
)
const originalVersions = Object.fromEntries(originalTopics.map((t) => [t.prompt_id, t.prompt_version]))
const semver = z.string().regex(/^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/)
// Catalogue 1.x can add items and pools without changing existing IDs or slots.
function compatible(source: string, target: string) {
  const [a, b, c] = semver.parse(source).split('.').map(Number)
  const [x, y, z] = semver.parse(target).split('.').map(Number)
  return a === x && (b < y || (b === y && c <= z))
}
const backupSchema = z.strictObject({
  version: z.literal(version),
  profile_id: z.uuid(),
  settings: settingsSchema,
  rounds: z.array(roundSchema),
  adventure: adventureSchema,
  events: z.array(eventSchema),
  prompts: z.array(promptSchema),
  paper: z.array(paperSchema),
  seen: z.array(z.string()),
  retained_round_ids: z.array(z.uuid()),
  catalogue_version: semver,
  bank_versions: z.record(promptSchema.shape.prompt_id, semver).optional(),
  caution: z.string(),
})
export function checkPrompts(prompts: Prompt[]) {
  const ids = new Set([...originalTopics, ...bank].map((x) => x.prompt_id))
  const existing = new Map<string, Prompt>()
  for (const p of prompts) {
    requireThat(!ids.has(p.prompt_id))
    const old = existing.get(p.prompt_id)
    if (old) {
      const [a, b, c] = old.prompt_version.split('.')
      requireThat(
        old.training_or_probe === p.training_or_probe &&
          p.prompt_version === a + '.' + b + '.' + (Number(c) + 1),
        409,
        'Please check the topic version and pool.',
      )
    }
    existing.set(p.prompt_id, p)
  }
}
export function migrate(input: unknown) {
  const base = z.looseObject({ version: z.enum(['1.0.0', version]) }).parse(input)
  // v1.1 adds independent paper records. A missing consent never opts in.
  if (base.version === '1.0.0') {
    base.version = version
    base.paper ??= []
    base.settings = {
      timing_enabled: false,
      ...z.looseObject({}).parse(base.settings),
    }
  }
  return backupSchema.parse(base)
}
function restoreSpeechSummary(round: Round) {
  const modes = new Set<Round['input_mode']>()
  const conflict = 'The recorded input method conflicts with a speech transcript. Check the backup file.'
  let missing = false
  for (const idea of round.raw_ideas) {
    const mode = idea.input_mode
    if (idea.provenance === 'speech_recognition_raw') {
      requireThat(!mode || mode === 'on_device_speech' || mode === 'mixed', 400, conflict)
      modes.add('on_device_speech')
    }
    if (mode) modes.add(mode)
    else missing = true
  }
  if (!modes.has('on_device_speech') && round.input_mode !== 'on_device_speech') return

  // Only rebuild the idea summary. Preserve the original fragments, parent
  // judgements, timing and historical measures of support.
  const summary = updateRound(round)
  round.raw_idea_count = summary.raw_idea_count
  round.automatic_exact_distinct_count = summary.automatic_exact_distinct_count
  round.distinct_idea_count = summary.distinct_idea_count
  round.distinct_count_method = summary.distinct_count_method

  // Historical files can omit per-fragment modes. Keep their declared
  // speech/mixed route unless the recorded fragments prove a mixture.
  if (modes.size > 1 || modes.has('mixed')) round.input_mode = 'mixed'
  else if (!missing && modes.size === 1) round.input_mode = [...modes][0]
  else requireThat(round.input_mode === 'on_device_speech' || round.input_mode === 'mixed', 400, conflict)
}
export function validate(input: unknown) {
  const b = migrate(input)
  const profile = b.profile_id
  requireThat(
    compatible(b.catalogue_version, catalogue.version),
    400,
    'This decoration catalogue requires another app release. The current records are unchanged.',
  )
  // Consent covers a particular collection, not future changes to it.
  const reviewed = b.bank_versions ?? originalVersions
  if (
    Object.keys(reviewed).length !== bank.length ||
    bank.some((t) => reviewed[t.prompt_id] !== t.prompt_version)
  ) {
    b.settings.bank_reviewed = false
  }
  requireThat(
    b.adventure.profile_id === profile &&
      b.adventure.reward_system_enabled === b.settings.reward_system_enabled,
  )
  checkPrompts(b.prompts)
  const observationIds = new Set<string>()
  for (const paper of b.paper) {
    const id = paper.observation_id?.toLowerCase()
    if (!id) continue
    requireThat(!observationIds.has(id), 400, 'The backup contains a duplicate paper observation ID.')
    observationIds.add(id)
  }
  const topics = new Map<string, (typeof originalTopics)[number]>()
  for (const t of [...originalTopics, ...bank, ...b.prompts]) {
    const key = t.prompt_id + ':' + t.prompt_version
    const previous = topics.get(key)
    requireThat(
      !previous ||
        (previous.prompt_text === t.prompt_text &&
          previous.genre === t.genre &&
          previous.training_or_probe === t.training_or_probe),
      400,
      'A topic changed without a new version. Please use a compatible app release.',
    )
    topics.set(key, t)
  }
  const topicIds = new Set([...topics.values()].map((p) => p.prompt_id))
  const roundIds = new Set(b.retained_round_ids)
  requireThat(roundIds.size === b.retained_round_ids.length)
  const seen = new Set(b.seen)
  requireThat(seen.size === b.seen.length && b.seen.every((id) => topicIds.has(id)))
  for (const r of b.rounds) {
    const p = topics.get(r.prompt_id + ':' + r.prompt_version)
    requireThat(
      p &&
        p.prompt_text === r.prompt_text &&
        p.genre === r.genre &&
        p.training_or_probe === r.training_or_probe &&
        seen.has(r.prompt_id),
      400,
      'This file has an unknown or changed topic. Restore with a release that supports the original version.',
    )
    requireThat(!roundIds.has(r.round_id) && r.profile_id === profile && r.revision > 0)
    restoreSpeechSummary(r)
    roundIds.add(r.round_id)
  }
  const events = new Map<string, (typeof b.events)[number]>()
  for (const e of b.events) {
    requireThat(e.profile_id === profile && roundIds.has(e.round_id))
    const previous = events.get(e.reward_event_id)
    requireThat(!previous || json(previous) === json(e))
    if (e.event_type === 'milestone_unlocked') {
      requireThat(
        rules.milestones.some((m) => m.id === e.event_key) || /^season_[1-9][0-9]*$/.test(e.event_key),
      )
    }
    if (e.event_type === 'cosmetic_choice_offered' || e.event_type === 'cosmetic_selected') {
      requireThat(
        e.payload.catalogue_version && compatible(e.payload.catalogue_version, b.catalogue_version),
        400,
        'A recorded decoration references an unsupported catalogue version.',
      )
      const pool = poolFor(e.payload.pool ?? '')
      requireThat(pool && e.payload.milestone)
      const id = e.payload.milestone
      const milestone = events.get('milestone_unlocked:' + id)
      requireThat(milestone?.round_id === e.round_id)
      if (e.event_type === 'cosmetic_choice_offered') requireThat(id === e.event_key)
      else
        requireThat(
          events.get('cosmetic_choice_offered:' + id)?.payload.pool === pool.id &&
            pool.options.some((o) => o.id === e.payload.item),
        )
    }
    events.set(e.reward_event_id, e)
  }
  b.events = [...events.values()]
  // Both sides of the association must agree. A retained island event
  // may reference a deleted round but still needs the original visit.
  const refs = new Map<string, string[]>()
  for (const event of b.events) {
    requireThat(events.has('explorer_visit:' + event.round_id))
    const linked = refs.get(event.round_id) ?? []
    linked.push(event.reward_event_id)
    refs.set(event.round_id, linked)
  }
  for (const round of b.rounds) {
    const context = round.reward_context
    const linked = refs.get(round.round_id) ?? []
    requireThat(context.eligible_participation_event === events.has('explorer_visit:' + round.round_id))
    requireThat(
      linked.length === context.reward_event_ids.length &&
        linked.every((id, i) => context.reward_event_ids[i] === id),
    )
  }
  for (const id of b.adventure.retained_history)
    requireThat(catalogue.pools.some((p) => p.options.some((x) => x.id === id)))
  for (const [slot, id] of Object.entries(b.adventure.cosmetic_equipped)) {
    requireThat(catalogue.pools.some((p) => p.slot === slot && p.options.some((x) => x.id === id)))
  }
  const state = rebuild(b.adventure, b.events)
  // Counts can be reconstructed. Never silently drop a chosen decoration
  // or an offer if the catalogue or a historical event is missing.
  for (const field of [
    'cosmetic_inventory',
    'offered_pools',
    'deferred_cosmetic_choices',
    'unlocked_milestone_ids',
    'badge_ids',
  ] as const) {
    const recorded = new Set(state[field])
    requireThat(
      b.adventure[field].every((id) => recorded.has(id)),
      400,
      'The island history is incomplete. Restore a file containing the original events.',
    )
  }
  for (const [slot, id] of Object.entries(b.adventure.cosmetic_equipped)) {
    requireThat(
      state.cosmetic_equipped[slot as keyof typeof state.cosmetic_equipped] === id,
      400,
      'An equipped decoration does not match the saved events.',
    )
  }
  b.adventure = state
  return b
}
export async function restore(store: Store, p: Profile | null, input: unknown) {
  const { backup, confirm, review } = z
    .object({ backup: z.unknown(), confirm: z.boolean(), review: z.string().nullable().optional() })
    .parse(input)
  const b = validate(backup)
  const id = b.profile_id
  // A replacement can erase a save made after this file was reviewed.
  // The transaction guard covers the remaining time between this check and the write.
  const version = p?.version ?? null
  if (confirm) {
    requireThat(
      review === version,
      409,
      'The family record changed or the review is out of date. Nothing was restored. Check the latest saved copy, then validate and review the backup again.',
    )
    await store.run(
      p,
      [
        store.db.prepare('DELETE FROM profiles'),
        store.create(id, b.settings, b.adventure),
        ...store.bulk(id, 'rounds', b.rounds),
        ...store.bulk(id, 'events', b.events),
        ...store.bulk(id, 'prompts', b.prompts),
        ...store.bulk(id, 'paper', b.paper),
        ...store.bulk(id, 'exposure', b.seen),
        ...store.bulk(id, 'deleted', b.retained_round_ids),
      ],
      { restoring: true },
    )
  }
  return { rounds: b.rounds.length, events: b.events.length, review: version }
}
