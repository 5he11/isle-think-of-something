// Only genre, pool and voluntary actions enter this module from gameplay.
import { z } from 'zod'
import badgeBook from '../content/badges.json'
import catalogue from '../content/cosmetics.json'
import rules from '../content/milestones.json'

const badges = {
  FIRST_LANDING: 'visit',
  STORY_TRAVELLER: 'story',
  OPINION_TRAVELLER: 'opinion',
  DETAIL_TRAVELLER: 'description',
  CLUE_EXPLORER: 'clue_requested',
  CHANGED_COURSE: 'skip',
  SAFE_STOP: 'stop',
  NEW_ADVENTURE_VISITOR: 'transfer_probe',
  ISLAND_EXPLORER: 'all_genres',
} as const
export const badgeRegistry = z
  .array(
    z
      .strictObject({
        id: z.enum(Object.keys(badges) as (keyof typeof badges)[]),
        title: z.string().min(1),
        predicate: z.string(),
      })
      .refine((b) => b.predicate === badges[b.id]),
  )
  .length(9)
  .refine((rows) => new Set(rows.map((x) => x.id)).size === rows.length)
export const registry = badgeRegistry.parse(badgeBook.badges)
export const action = z.enum([
  'idea_added',
  'clue_requested',
  'strategy_selected',
  'information_needed',
  'skip',
  'stop',
  'round_complete',
])
type Action = z.infer<typeof action>
export const eventSchema = z
  .strictObject({
    schema_version: z.literal('1.0.0'),
    reward_rules_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    reward_event_id: z.string().min(1).max(192),
    profile_id: z.uuid(),
    round_id: z.uuid(),
    event_type: z.enum([
      'explorer_visit',
      'badge_awarded',
      'milestone_unlocked',
      'cosmetic_choice_offered',
      'cosmetic_selected',
    ]),
    event_key: z.string().min(1).max(160),
    occurred_at: z.iso.datetime(),
    trigger: z.strictObject({
      prompt_seen: z.literal(true),
      intentional_action: action,
    }),
    performance_contingent: z.literal(false),
    idea_count_used_for_eligibility: z.literal(false),
    time_used_for_eligibility: z.literal(false),
    cue_independence_used_for_eligibility: z.literal(false),
    quality_used_for_eligibility: z.literal(false),
    payload: z.strictObject({
      pool: z.string().optional(),
      item: z.string().optional(),
      milestone: z.string().optional(),
      catalogue_version: z.string().optional(),
    }),
  })
  .refine(
    (e) =>
      e.reward_event_id === e.event_type + ':' + e.event_key &&
      (e.event_type !== 'explorer_visit' ||
        (e.event_key === e.round_id &&
          e.trigger.intentional_action !== 'round_complete')) &&
      (e.event_type !== 'badge_awarded' || Object.hasOwn(badges, e.event_key)),
  )
export type RewardEvent = z.infer<typeof eventSchema>
const ids = z
  .array(z.string().min(1).max(192))
  .refine((xs) => new Set(xs).size === xs.length)
const slots = z.enum([
  'harbour_flag',
  'garden_path',
  'reading_nook',
  'workshop_theme',
  'tree_decoration',
  'island_animal',
  'telescope',
  'lantern',
  'sail',
  'sculpture',
])
export const adventureSchema = z.strictObject({
  schema_version: z.literal('1.0.0'),
  profile_id: z.uuid(),
  reward_system_enabled: z.boolean(),
  unique_eligible_visit_count: z.int().nonnegative(),
  current_chapter: z.enum([
    'harbour',
    'garden',
    'library',
    'workshop',
    'hill',
    'observatory',
    'main_complete',
    'island_seasons',
  ]),
  unlocked_milestone_ids: ids,
  badge_ids: ids,
  cosmetic_inventory: ids,
  cosmetic_equipped: z.partialRecord(slots, z.string()),
  deferred_cosmetic_choices: ids,
  offered_pools: ids,
  retained_history: ids,
  seen_notifications: ids,
  last_committed_reward_event_id: z.string().nullable(),
  updated_at: z.iso.datetime(),
})
export type AdventureState = z.infer<typeof adventureSchema>
export function initialAdventure(profile_id: string): AdventureState {
  return {
    schema_version: '1.0.0',
    profile_id,
    reward_system_enabled: true,
    unique_eligible_visit_count: 0,
    current_chapter: 'harbour',
    unlocked_milestone_ids: [],
    badge_ids: [],
    cosmetic_inventory: [],
    cosmetic_equipped: {},
    deferred_cosmetic_choices: [],
    offered_pools: [],
    retained_history: [],
    seen_notifications: [],
    last_committed_reward_event_id: null,
    updated_at: new Date().toISOString(),
  }
}
type Visit = {
  round_id: string
  prompt_seen: boolean
  intentional_action: Action
  genre: 'story' | 'opinion' | 'description'
  training_or_probe: 'training' | 'measured' | 'transfer_probe'
}
export function adventure_progression(v: Visit) {
  return v.round_id &&
    v.prompt_seen &&
    v.intentional_action !== 'round_complete' &&
    action.safeParse(v.intentional_action).success
    ? 'explorer_visit:' + v.round_id
    : null
}
function event(
  profile_id: string,
  v: Pick<Visit, 'round_id' | 'intentional_action'>,
  type: RewardEvent['event_type'],
  key: string,
  payload: RewardEvent['payload'] = {},
  version = rules.reward_rules_version,
): RewardEvent {
  return {
    schema_version: '1.0.0',
    reward_rules_version: version,
    reward_event_id: type + ':' + key,
    profile_id,
    round_id: v.round_id,
    event_type: type,
    event_key: key,
    occurred_at: new Date().toISOString(),
    trigger: { prompt_seen: true, intentional_action: v.intentional_action },
    performance_contingent: false,
    idea_count_used_for_eligibility: false,
    time_used_for_eligibility: false,
    cue_independence_used_for_eligibility: false,
    quality_used_for_eligibility: false,
    payload,
  }
}
export function poolFor(id: string) {
  return catalogue.pools.find((p) => p.id === id)
}
function add(list: string[], key: string) {
  if (!list.includes(key)) list.push(key)
}
function chapter(ids: string[]): AdventureState['current_chapter'] {
  if (ids.some((id) => id.startsWith('season_'))) return 'island_seasons'
  const latest = [...rules.milestones].reverse().find((m) => ids.includes(m.id))
  return adventureSchema.shape.current_chapter.parse(
    latest?.chapter ?? 'harbour',
  )
}
function apply(s: AdventureState, e: RewardEvent) {
  switch (e.event_type) {
    case 'explorer_visit':
      s.unique_eligible_visit_count++
      break
    case 'badge_awarded':
      add(s.badge_ids, e.event_key)
      break
    case 'milestone_unlocked':
      add(s.unlocked_milestone_ids, e.event_key)
      s.current_chapter = chapter(s.unlocked_milestone_ids)
      break
    case 'cosmetic_choice_offered':
      add(s.offered_pools, e.payload.pool!)
      add(s.deferred_cosmetic_choices, e.payload.pool!)
      break
    case 'cosmetic_selected': {
      const pool = poolFor(e.payload.pool!)!
      const item = e.payload.item!
      add(s.cosmetic_inventory, item)
      s.cosmetic_equipped[slots.parse(pool.slot)] = item
      s.deferred_cosmetic_choices = s.deferred_cosmetic_choices.filter(
        (id) => id !== pool.id,
      )
      break
    }
  }
  s.last_committed_reward_event_id = e.reward_event_id
  s.updated_at = e.occurred_at
}
// Distinct later actions can award a badge, but the visit is committed once.
export function explore(
  prior: AdventureState,
  visit: Visit,
  committed: readonly string[],
  config = rules,
) {
  const state = structuredClone(prior)
  const events: RewardEvent[] = []
  const id = adventure_progression(visit)
  if (!state.reward_system_enabled || !id) return { state, events }
  function record(
    type: RewardEvent['event_type'],
    key: string,
    payload: RewardEvent['payload'] = {},
  ) {
    const row = event(
      state.profile_id,
      visit,
      type,
      key,
      payload,
      config.reward_rules_version,
    )
    events.push(row)
    apply(state, row)
  }
  if (!committed.includes(id)) {
    record('explorer_visit', visit.round_id)
    const n = state.unique_eligible_visit_count
    const due = config.milestones.filter((m) => m.eligible_visit_threshold <= n)
    const beyond =
      n -
      config.milestones[config.milestones.length - 1].eligible_visit_threshold
    const season = beyond / config.season_interval
    const offers = due.map((m) => ({ id: m.id, pool: m.choice_pool }))
    if (season > 0 && Number.isInteger(season)) {
      offers.push({
        id: 'season_' + season,
        pool: catalogue.seasons[(season - 1) % catalogue.seasons.length],
      })
    }
    for (const m of offers) {
      if (state.unlocked_milestone_ids.includes(m.id)) continue
      record('milestone_unlocked', m.id)
      record('cosmetic_choice_offered', m.id, {
        milestone: m.id,
        pool: m.pool,
        catalogue_version: catalogue.version,
      })
    }
  }
  const experiences = new Set<string>([
    'visit',
    visit.genre,
    visit.intentional_action,
    visit.training_or_probe,
  ])
  for (const b of registry) {
    if (state.badge_ids.includes(b.id)) continue
    if (
      b.predicate === 'all_genres'
        ? ['STORY_TRAVELLER', 'OPINION_TRAVELLER', 'DETAIL_TRAVELLER'].every(
            (id) => state.badge_ids.includes(id),
          )
        : experiences.has(b.predicate)
    )
      record('badge_awarded', b.id)
  }
  return { state, events }
}

export function choose(
  prior: AdventureState,
  offer: RewardEvent,
  item: string,
  requestId: string,
) {
  const pool = poolFor(offer.payload.pool ?? '')
  if (
    offer.event_type !== 'cosmetic_choice_offered' ||
    offer.profile_id !== prior.profile_id ||
    !pool ||
    !prior.offered_pools.includes(pool.id) ||
    !pool.options.some((x) => x.id === item)
  )
    return null
  const state = structuredClone(prior)
  const selection = event(
    state.profile_id,
    {
      round_id: offer.round_id,
      intentional_action: offer.trigger.intentional_action,
    },
    'cosmetic_selected',
    requestId,
    {
      pool: pool.id,
      item,
      milestone: offer.event_key,
      catalogue_version: catalogue.version,
    },
  )
  apply(state, selection)
  return { state, selection }
}
export function resetChoices(prior: AdventureState): AdventureState {
  return {
    ...prior,
    cosmetic_inventory: [],
    cosmetic_equipped: {},
    retained_history: [],
    deferred_cosmetic_choices: [...prior.offered_pools],
    updated_at: new Date().toISOString(),
  }
}
// Rebuild only committed facts. Historic rules may have different thresholds.
export function rebuild(
  prior: AdventureState,
  events: RewardEvent[],
  retain = false,
) {
  const s = initialAdventure(prior.profile_id)
  const seen = new Set<string>()
  for (const e of events) {
    if (!seen.has(e.reward_event_id)) apply(s, e)
    seen.add(e.reward_event_id)
  }
  s.reward_system_enabled = prior.reward_system_enabled
  s.seen_notifications = prior.seen_notifications.filter((id) =>
    s.unlocked_milestone_ids.includes(id),
  )
  s.retained_history = [...prior.retained_history]
  if (retain) {
    for (const item of prior.cosmetic_inventory)
      if (!s.cosmetic_inventory.includes(item)) add(s.retained_history, item)
    s.cosmetic_equipped = { ...prior.cosmetic_equipped }
  } else {
    for (const [slot, id] of Object.entries(prior.cosmetic_equipped)) {
      if (s.retained_history.includes(id))
        s.cosmetic_equipped[slots.parse(slot)] = id
    }
  }
  for (const item of s.retained_history) add(s.cosmetic_inventory, item)
  s.updated_at = prior.updated_at
  return s
}
