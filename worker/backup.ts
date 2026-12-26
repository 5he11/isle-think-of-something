import { z } from 'zod'
import { roundSchema, settingsSchema } from '../src/domain/types'
import { adventureSchema, eventSchema, poolFor, rebuild } from '../src/adventure'
import { promptSchema, bank, type Prompt } from '../src/content/prompts'
import catalogue from '../src/content/cosmetics.json'
import rules from '../src/content/milestones.json'
import { type Profile, Store, paperSchema, json } from './repository'
import { requireThat } from './access'

import { version } from './family'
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
  catalogue_version: z.literal(catalogue.version),
  caution: z.string(),
})
export function checkPrompts(prompts: Prompt[]) {
  const ids = new Set(bank.map((x) => x.prompt_id))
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
export function validate(input: unknown) {
  const b = migrate(input)
  const profile = b.profile_id
  requireThat(
    b.adventure.profile_id === profile &&
      b.adventure.reward_system_enabled === b.settings.reward_system_enabled,
  )
  checkPrompts(b.prompts)
  const topics = new Map([...bank, ...b.prompts].map((p) => [p.prompt_id + ':' + p.prompt_version, p]))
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
    )
    requireThat(!roundIds.has(r.round_id) && r.profile_id === profile && r.revision > 0)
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
  b.adventure = rebuild(b.adventure, b.events)
  return b
}
export async function restore(store: Store, p: Profile | null, input: unknown) {
  const { backup, confirm } = z.object({ backup: z.unknown(), confirm: z.boolean() }).parse(input)
  const b = validate(backup)
  const id = b.profile_id
  if (confirm) {
    await store.run(p, [
      store.db.prepare('DELETE FROM profiles'),
      store.create(id, b.settings, b.adventure),
      ...store.bulk(id, 'rounds', b.rounds),
      ...store.bulk(id, 'events', b.events),
      ...store.bulk(id, 'prompts', b.prompts),
      ...store.bulk(id, 'paper', b.paper),
      ...store.bulk(id, 'exposure', b.seen),
      ...store.bulk(id, 'deleted', b.retained_round_ids),
    ])
  }
  return { rounds: b.rounds.length, events: b.events.length }
}
