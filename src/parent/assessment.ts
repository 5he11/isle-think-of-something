import type { Round } from '../domain/types'
import { firstIdeas, observed } from './adaptation'

export function proportion<T>(records: T[], check: (r: T) => boolean | null) {
  const values = records.map(check)
  const yes = values.filter((v) => v === true).length,
    n = values.filter((v) => v != null).length
  return { yes, n, missing: records.length - n, percent: n ? Math.round((100 * yes) / n) : null }
}

export function groups<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const name = key(item)
    if (!map.has(name)) map.set(name, [])
    map.get(name)!.push(item)
  }
  return [...map]
}

function frequencies(records: Round[], key: (item: Round) => string | number) {
  return Object.fromEntries(groups(records, (r) => String(key(r))).map(([k, v]) => [k, v.length]))
}

function median(values: number[]) {
  if (!values.length) return null
  values.sort((a, b) => a - b)
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2
}

const zero = (n: number | null) => (n == null ? null : n === 0)
export function learning(rounds: Round[]) {
  const sample = rounds.filter(observed)
  const portal = sample.filter(
    (r) => r.mode === 'context_bridge' && r.perspective_used === 'third_person_character',
  )
  const transfer = rounds.filter(
    (r) =>
      r.training_or_probe === 'transfer_probe' &&
      !r.prompt_seen_before &&
      !r.observation.invalid &&
      !r.observation.interrupted,
  )
  const paper = (withPlan: boolean) =>
    proportion(
      rounds.filter((r) => r.optional_offline_writing.child_used_game_plan === withPlan),
      (r) =>
        r.optional_offline_writing.attempted
          ? r.optional_offline_writing.started_without_content_prompt
          : null,
    )
  return {
    included: sample.length,
    excluded: rounds.length - sample.length,
    interrupted: rounds.filter((r) => r.observation.interrupted).length,
    rates: {
      'Ideas before a requested clue': proportion(sample, (r) => {
        const n = firstIdeas(r)
        return n == null ? null : n > 0
      }),
      'No adult content suggestions': proportion(sample, (r) => zero(r.assistance.adult_content_ideas_given)),
      'Generated ideas without adult content help': proportion(sample, (r) =>
        r.assistance.adult_content_ideas_given == null
          ? null
          : r.assistance.adult_content_ideas_given === 0 && r.raw_idea_count > 0,
      ),
      'Ideas after third-person framing': proportion(portal, (r) => r.raw_idea_count > 0),
      'Fresh topic attempted': proportion(transfer, (r) => r.transfer_metrics?.attempted ?? null),
      'Fresh topic attempted without adult suggestions': proportion(transfer, (r) =>
        r.transfer_metrics?.attempted ? zero(r.assistance.adult_content_ideas_given) : null,
      ),
      'Fresh topic completed without adult suggestions': proportion(
        transfer,
        (r) => r.transfer_metrics?.completed_without_adult_content_help ?? null,
      ),
      'Independent paper start with a plan': paper(true),
      'Independent paper start without a plan': paper(false),
    },
    topicAndMode: frequencies(sample, (r) => r.genre + ' / ' + r.mode),
    automaticStartingQuestion: frequencies(sample, (r) =>
      r.cue_history.some((c) => c.automatic && c.cue_level === 3) ? 'Shown' : 'No full question',
    ),
    initialSupport: frequencies(sample, (r) => r.initial_cue_level),
    medianHighestSupport: Object.fromEntries(
      groups(sample, (r) => r.genre + ' / ' + r.mode).map(([k, v]) => [
        k,
        median(v.map((r) => r.highest_support_used)),
      ]),
    ),
    requestedClues: frequencies(sample, (r) => r.assistance.child_requested_hint_count),
    adultSuggestions: frequencies(sample, (r) => r.assistance.adult_content_ideas_given ?? 'Unknown'),
    adultReminders: frequencies(sample, (r) => r.assistance.adult_strategy_reminders ?? 'Unknown'),
    familiarity: frequencies(sample, (r) => r.topic_familiarity),
    novelty: frequencies(sample, (r) => (r.prompt_seen_before ? 'Seen' : 'Fresh')),
    selection: frequencies(sample, (r) => r.selection.method),
    exactDistinct: frequencies(sample, (r) => r.automatic_exact_distinct_count),
    reviewedDistinct: frequencies(
      sample.filter((r) => r.parent_semantic_duplicate_groups.length > 0),
      (r) => r.distinct_idea_count,
    ),
    parentTags: groups(
      rounds.flatMap((r) => r.observation.learning_tags),
      (v) => v,
    ).map(([tag, list]) => tag + ' × ' + list.length),
  }
}

export function engagement(rounds: Round[]) {
  return [true, false].map((enabled) => {
    const sample = rounds.filter((r) => r.reward_context.reward_system_enabled === enabled)
    const contexts = sample.map((r) => r.reward_context)
    return {
      enabled,
      rounds: sample.length,
      opened: proportion(contexts, (a) => a.child_opened_reward_screen),
      continued: proportion(contexts, (a) => a.continued_voluntarily_after_reward),
      selected: proportion(
        sample.filter((r) => r.reward_context.cosmetic_choice_offered != null),
        (r) =>
          r.reward_context.cosmetic_choice_selected
            ? true
            : r.observation.adventure_tags.includes('chose later')
              ? false
              : null,
      ),
      pressure: proportion(sample, (r) => r.observation.pressure),
      observations: groups(
        sample.flatMap((r) => r.observation.adventure_tags),
        (v) => v,
      ).map(([tag, list]) => tag + ' × ' + list.length),
    }
  })
}
