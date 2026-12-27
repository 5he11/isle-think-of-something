import { z } from 'zod'
import type { AdventureState, RewardEvent } from '../adventure'
import type { Prompt } from '../content/prompts'
import { operators } from '../content/operators'

export const CAUTION =
  'Adventure progression records participation and exploration, not writing skill or mastery.'
const count = z.number().int().nonnegative()
const level = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
const genre = z.enum(['story', 'opinion', 'description'])
const mode = z.enum(['idea_basket', 'context_bridge', 'change_lab', 'mixed'])
const pool = z.enum(['training', 'measured', 'transfer_probe'])
const source = z.enum(['child_typing', 'parent_scribe_verbatim', 'on_device_speech', 'mixed'])
const action = z.enum([
  'idea_added',
  'clue_requested',
  'strategy_selected',
  'information_needed',
  'skip',
  'stop',
  'round_complete',
])
export const stages = [
  'IDLE',
  'ISLAND_HOME',
  'PARENT_SETUP_OPTIONAL',
  'MODE_SELECT',
  'GENRE_SELECT',
  'PROMPT_SELECT_OR_DRAW',
  'FAMILIARITY_CHECK_OPTIONAL',
  'CONTEXT_BRIDGE_OPTIONAL',
  'GENERATION',
  'GENERATION_CUE',
  'GENERATION_COMPLETE',
  'SELECTION',
  'OPTIONAL_STRETCH',
  'OPTIONAL_OFFLINE_CHECK',
  'CHILD_COMPLETE',
  'SKIPPED',
  'STOPPED',
  'REWARD_COMMIT',
  'REWARD_REVEAL_OPTIONAL',
  'RETURN_TO_ISLAND',
  'PARENT_REVIEW_OPTIONAL',
  'SAVE',
  'EXPORT_OPTIONAL',
  'DONE',
] as const
export type Stage = (typeof stages)[number]
export type Level = z.infer<typeof level>
export type Mode = z.infer<typeof mode>
export type Genre = z.infer<typeof genre>
export type Pool = z.infer<typeof pool>
export type Action = z.infer<typeof action>
const flag = z.boolean()
const observed = flag.nullable()
const text = z.string()
const list = z.array(text)
const note = text.nullable()
const time = z.iso.datetime().nullable()
export const settingsSchema = z.strictObject({
  display_name: text.max(80),
  pseudonym: text.min(1).max(80),
  reward_system_enabled: flag,
  reward_notifications_enabled: flag,
  island_visible: flag,
  record_hidden: flag,
  reduced_motion: flag,
  animations_enabled: flag,
  transfer_enabled: flag,
  transfer_lower: flag,
  paper_enabled: flag,
  timing_enabled: flag,
  bank_reviewed: flag,
  backup_reminder: flag,
  overrides: z.record(
    z.string().regex(/^(story|opinion|description):(idea_basket|context_bridge|change_lab|mixed)$/),
    level,
  ),
  inaccessible_threshold: count.min(2).max(20),
})
export type Settings = z.infer<typeof settingsSchema>
export const defaultSettings: Settings = {
  display_name: '',
  pseudonym: 'H',
  reward_system_enabled: true,
  reward_notifications_enabled: true,
  island_visible: true,
  record_hidden: true,
  reduced_motion: false,
  animations_enabled: true,
  transfer_enabled: false,
  transfer_lower: false,
  paper_enabled: false,
  timing_enabled: false,
  bank_reviewed: false,
  backup_reminder: false,
  overrides: {},
  inaccessible_threshold: 2,
}
const submission = z.strictObject({
  status: z.enum(['not_submitted', 'copied_by_parent', 'exported_file', 'parent_marked_submitted']),
  method: z.enum(['clipboard', 'json_file', 'markdown_file', 'csv_file', 'manual']).nullable(),
  submitted_by_parent: flag,
})
const observationSchema = z.strictObject({
  assessed: flag,
  distress: observed,
  inaccessible: observed,
  interrupted: observed,
  invalid: flag,
  learning_tags: list,
  adventure_tags: list,
  clarification: note,
  notes: note,
  pressure: observed,
  paper_notes: note,
})
export type Observation = z.infer<typeof observationSchema>
export const emptyObservation: Observation = {
  assessed: false,
  distress: null,
  inaccessible: null,
  interrupted: null,
  invalid: false,
  learning_tags: [],
  adventure_tags: [],
  clarification: null,
  notes: null,
  pressure: null,
  paper_notes: null,
}
const ideaSchema = z.strictObject({
  idea_id: z.uuid(),
  text: text.refine((v) => v.trim().length > 0),
  provenance: z.enum([
    'child',
    'game_scaffold',
    'adult_content_help',
    'adult_strategy_prompt',
    'speech_recognition_raw',
    'parent_transcription_correction',
  ]),
  operator_tag: text.optional(),
  input_mode: source.optional(),
  created_order: count.positive(),
})
export type Idea = z.infer<typeof ideaSchema>
export const roundSchema = z
  .strictObject({
    schema_version: z.literal('2.0.0'),
    round_id: z.uuid(),
    profile_id: z.uuid(),
    local_date: z.iso.date(),
    revision: count,
    stage: z.enum(stages),
    actions: z.array(action),
    prompt_id: text.min(1),
    prompt_version: text.min(1),
    prompt_text: text.min(1),
    genre,
    mode,
    training_or_probe: pool,
    prompt_seen_before: flag,
    topic_familiarity: z.enum(['familiar', 'somewhat_familiar', 'unfamiliar', 'not_answered']),
    hypothetical_distance_start: z.enum([
      'real_self',
      'possible_self',
      'third_person_character',
      'far_fictional',
      'not_applicable',
    ]),
    perspective_used: z.enum(['first_person', 'third_person_character', 'observer', 'not_applicable']),
    operator_version: text,
    operator: list,
    input_mode: source,
    raw_ideas: z.array(ideaSchema),
    raw_idea_count: count,
    automatic_exact_distinct_count: count,
    parent_semantic_duplicate_groups: z.array(list),
    distinct_idea_count: count,
    distinct_count_method: text,
    game_supplied_content: z.array(
      z.strictObject({ type: text, text, counts_as_child_idea: z.literal(false) }),
    ),
    cue_history: z.array(
      z.strictObject({
        cue_level: level,
        operator: text.optional(),
        text: text.optional(),
        requested_by_child: flag,
        automatic: flag,
      }),
    ),
    initial_cue_level: level,
    highest_support_used: level,
    ideas_before_first_requested_cue: count.nullable(),
    selection: z.strictObject({
      selection_phase_separate_from_generation: z.literal(true),
      method: z.enum(['child_pick_any', 'surprise_me_random_child_idea', 'keep_all', 'none']),
      selected_idea_ids: list,
      choice_latency_ms: count.nullable(),
      choice_latency_valid: observed,
      timing_recorded: flag,
    }),
    timing: z.strictObject({
      enabled: flag,
      round_started_at: time,
      round_finished_at: time,
      pause_intervals: z.array(z.strictObject({ start: z.iso.datetime(), end: time })),
      notes: text.optional(),
      first_idea_latency_ms: count.nullable(),
      first_idea_latency_valid: observed,
      selection_started_at: time,
    }),
    assistance: z.strictObject({
      adult_content_ideas_given: count.nullable(),
      adult_strategy_reminders: count.nullable(),
      game_content_ideas_given_during_generation: count,
      child_requested_hint_count: count,
    }),
    skips: z.strictObject({
      prompt_skipped: flag,
      cue_skips: count,
      round_stopped_early: flag,
      stop_reason: z.enum(['child_choice', 'parent_choice', 'technical', 'not_recorded']).optional(),
    }),
    transfer_metrics: z
      .strictObject({
        novel_prompt: flag,
        attempted: observed,
        completed_without_adult_content_help: observed,
        support_level_used: level,
        ideas_before_first_requested_cue: count.nullable(),
      })
      .nullable(),
    optional_offline_writing: z.strictObject({
      attempted: observed,
      started_without_content_prompt: observed,
      adult_content_prompts_count: count.nullable(),
      child_used_game_plan: observed,
      child_generated_plan_notes: count.nullable(),
    }),
    parent_observation: note,
    observation: observationSchema,
    missing_data: list,
    interpretation_caution: text,
    reward_context: z.strictObject({
      reward_schema_version: z.literal('1.0.0'),
      reward_rules_version: text.min(1),
      reward_system_enabled: flag,
      adventure_chapter_before: text,
      adventure_chapter_after: text,
      eligible_participation_event: flag,
      reward_event_ids: list,
      milestone_unlocked_this_round: list,
      badge_events: list,
      cosmetic_choice_offered: note,
      cosmetic_choice_selected: note,
      decoration_exit: z.enum(['later', 'skip', 'stop']).optional(),
      session: z
        .strictObject({
          id: z.uuid(),
          opened_island: flag,
          new_round_from_harbour: flag,
          followed_reveal: flag,
          visible: flag,
          notifications: flag,
        })
        .optional(),
      child_opened_reward_screen: flag,
      continued_voluntarily_after_reward: observed,
      reward_related_parent_observation: note,
    }),
    chatgpt_submission: submission,
    export_history: z.array(submission),
    strategy_taps: list,
    bridge: z
      .strictObject({
        known: text,
        name: text,
        route: text,
        provenance: z.literal('child').optional(),
        child_ideas_before: count.optional(),
      })
      .nullable(),
    stretch: note,
    paper_invited: observed,
  })
  .superRefine((r, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', message })
    const ids = new Set(r.raw_ideas.map((i) => i.idea_id))
    if (ids.size !== r.raw_ideas.length || r.raw_ideas.some((i, k) => i.created_order !== k + 1))
      bad('Check fragment identity and order')
    const child = new Set(r.raw_ideas.filter((i) => i.provenance === 'child').map((i) => i.idea_id))
    const selected = r.selection.selected_idea_ids
    if (
      selected.some((id) => !child.has(id)) ||
      new Set(selected).size !== selected.length ||
      selected.length !==
        (r.selection.method === 'none' ? 0 : r.selection.method === 'keep_all' ? child.size : 1)
    )
      bad('Check selection')
    const grouped = r.parent_semantic_duplicate_groups.flat()
    if (
      grouped.some((id) => !child.has(id)) ||
      new Set(grouped).size !== grouped.length ||
      r.parent_semantic_duplicate_groups.some((g) => g.length < 2)
    )
      bad('Check duplicates')
    if (
      !r.timing.enabled &&
      (r.selection.timing_recorded ||
        r.selection.choice_latency_ms !== null ||
        r.selection.choice_latency_valid !== null ||
        r.timing.first_idea_latency_ms !== null ||
        r.timing.first_idea_latency_valid !== null ||
        r.timing.round_started_at ||
        r.timing.round_finished_at ||
        r.timing.selection_started_at ||
        r.timing.pause_intervals.length)
    )
      bad('Timing without consent')
    if (
      r.chatgpt_submission.submitted_by_parent !==
      (r.chatgpt_submission.status === 'parent_marked_submitted')
    )
      bad('Check submission history')
  })
export type Round = z.infer<typeof roundSchema>
export type Family = {
  // Live concurrency checks stay outside round records and portable backups.
  restore_id?: string
  settings_revision?: string
  profile_id: string
  settings: Settings
  rounds: Round[]
  adventure: AdventureState
  events: RewardEvent[]
  prompts: Prompt[]
  paper?: {
    observation_id?: string
    date: string
    prompt: string
    writing: Round['optional_offline_writing']
    notes: string | null
  }[]
}
export type Game = {
  restore_id?: string
  profile_id: string
  settings: Settings
  seen: string[]
  prompts: Prompt[]
  support: Record<string, Level>
  fixed_support?: string[]
  adventure: AdventureState | null
  resume: Round | null
}
export function newRound(game: Game, prompt: Prompt, mode: Mode): Round {
  const now = new Date()
  const genre = prompt.genre
  const key = genre + ':' + mode
  const support = game.settings.overrides[key] ?? game.support[key] ?? 3
  const fixed = game.fixed_support?.includes(key) || game.settings.overrides[key] != null
  const probe = prompt.training_or_probe === 'transfer_probe'
  const initial = (
    probe && game.settings.transfer_lower && !fixed ? Math.max(0, support - 1) : support
  ) as Level
  const chapter = game.adventure?.current_chapter ?? 'harbour'
  const seen = game.seen.includes(prompt.prompt_id)
  const timed = game.settings.timing_enabled
  return {
    schema_version: '2.0.0',
    round_id: crypto.randomUUID(),
    profile_id: game.profile_id,
    local_date: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    revision: 0,
    stage: 'FAMILIARITY_CHECK_OPTIONAL',
    actions: [],
    prompt_id: prompt.prompt_id,
    prompt_version: prompt.prompt_version,
    prompt_text: prompt.prompt_text,
    genre,
    mode,
    training_or_probe: prompt.training_or_probe,
    prompt_seen_before: seen,
    topic_familiarity: 'not_answered',
    hypothetical_distance_start: prompt.hypothetical_distance_default,
    perspective_used: 'not_applicable',
    operator_version: operators[genre].version,
    operator: operators[genre].steps.map((s) => s.name),
    input_mode: 'child_typing',
    raw_ideas: [],
    raw_idea_count: 0,
    automatic_exact_distinct_count: 0,
    parent_semantic_duplicate_groups: [],
    distinct_idea_count: 0,
    distinct_count_method: 'exact_normalised',
    game_supplied_content: [],
    cue_history: [],
    initial_cue_level: initial,
    highest_support_used: initial,
    ideas_before_first_requested_cue: null,
    selection: {
      selection_phase_separate_from_generation: true,
      method: 'none',
      selected_idea_ids: [],
      choice_latency_ms: null,
      choice_latency_valid: null,
      timing_recorded: false,
    },
    timing: {
      enabled: timed,
      round_started_at: timed ? now.toISOString() : null,
      round_finished_at: null,
      pause_intervals: [],
      first_idea_latency_ms: null,
      first_idea_latency_valid: null,
      selection_started_at: null,
    },
    assistance: {
      adult_content_ideas_given: null,
      adult_strategy_reminders: null,
      game_content_ideas_given_during_generation: 0,
      child_requested_hint_count: 0,
    },
    skips: { prompt_skipped: false, cue_skips: 0, round_stopped_early: false },
    transfer_metrics: probe
      ? {
          novel_prompt: !seen,
          attempted: null,
          completed_without_adult_content_help: null,
          support_level_used: initial,
          ideas_before_first_requested_cue: null,
        }
      : null,
    optional_offline_writing: {
      attempted: null,
      started_without_content_prompt: null,
      adult_content_prompts_count: null,
      child_used_game_plan: null,
      child_generated_plan_notes: null,
    },
    parent_observation: null,
    observation: structuredClone(emptyObservation),
    missing_data: timed ? [] : ['Timing off'],
    interpretation_caution:
      CAUTION +
      ' This is one observational round. Do not infer diagnosis, intelligence, creativity level or improvement from one record.',
    reward_context: {
      reward_schema_version: '1.0.0',
      reward_rules_version: '1.0.0',
      reward_system_enabled: game.settings.reward_system_enabled,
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
    },
    chatgpt_submission: { status: 'not_submitted', method: null, submitted_by_parent: false },
    export_history: [],
    strategy_taps: [],
    bridge: null,
    stretch: null,
    paper_invited: null,
  }
}
// Comparison only. Punctuation is part of the child's phrasing.
export const normalise = (s: string) => s.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-GB')
export function updateRound(r: Round): Round {
  const ideas = r.raw_ideas.filter((i) => i.provenance === 'child')
  const keys = new Map(ideas.map((i) => [i.idea_id, normalise(i.text)]))
  const exact = new Set(keys.values()).size
  // Join reviewed groups transitively through exact matches.
  for (const group of r.parent_semantic_duplicate_groups) {
    const members = new Set(group.map((id) => keys.get(id)))
    for (const [id, key] of keys) if (members.has(key)) keys.set(id, keys.get(group[0])!)
  }
  const hints = r.cue_history.filter((c) => c.requested_by_child).length
  const before = hints ? (r.ideas_before_first_requested_cue ?? ideas.length) : null
  const highest = Math.max(r.initial_cue_level, ...r.cue_history.map((c) => c.cue_level)) as Level
  const adult = (kind: string, n: number | null) => {
    const total = r.raw_ideas.filter((i) => i.provenance === kind).length
    return total ? Math.max(n ?? 0, total) : n
  }
  return {
    ...r,
    raw_idea_count: ideas.length,
    automatic_exact_distinct_count: exact,
    distinct_idea_count: new Set(keys.values()).size,
    distinct_count_method: r.parent_semantic_duplicate_groups.length
      ? 'parent_reviewed'
      : 'exact_normalised',
    highest_support_used: highest,
    ideas_before_first_requested_cue: before,
    assistance: {
      ...r.assistance,
      child_requested_hint_count: hints,
      adult_content_ideas_given: adult('adult_content_help', r.assistance.adult_content_ideas_given),
      adult_strategy_reminders: adult('adult_strategy_prompt', r.assistance.adult_strategy_reminders),
    },
    transfer_metrics: r.transfer_metrics
      ? {
          ...r.transfer_metrics,
          support_level_used: highest,
          ideas_before_first_requested_cue: before,
          attempted: ideas.length ? true : r.transfer_metrics.attempted,
        }
      : null,
  }
}
