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
      'No adult content suggestions': proportion(sample, (r) =>
        zero(r.assistance.adult_content_ideas_given),
      ),
      'Generated ideas without adult content help': proportion(sample, (r) =>
        r.assistance.adult_content_ideas_given == null
          ? null
          : r.assistance.adult_content_ideas_given === 0 && r.raw_idea_count > 0,
      ),
      'Ideas after third-person framing': proportion(portal, (r) => {
        // A child may add an idea, then change the character. Older records did
        // not store an idea count at framing, so the order can be unknown.
        const before = r.bridge?.child_ideas_before
        if (before == null || before > r.raw_idea_count) return null
        return r.raw_idea_count > before
      }),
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
    changeLabCategoriesSelected: groups(
      sample.filter((r) => r.mode === 'change_lab').flatMap((r) => r.strategy_taps),
      (category) => category,
    ).map(([category, taps]) => category + ' × ' + taps.length),
    automaticStartingQuestion: frequencies(sample, (r) => {
      const first = r.cue_history[0]
      return r.initial_cue_level === 3 && first?.automatic && first.cue_level === 3
        ? 'Shown'
        : 'No full question'
    }),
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
    const sessions = groups(
      contexts.flatMap((a) => (a.session ? [a.session] : [])),
      (s) => s.id,
    )
    const sessionsWith = (key: 'opened_island' | 'new_round_from_harbour' | 'followed_reveal') =>
      sessions.filter(([, items]) => items.some((s) => s[key])).length
    const exits = (stage: 'STOPPED' | 'SKIPPED', exit: 'stop' | 'skip') =>
      sample.filter(
        (r) =>
          r.reward_context.decoration_exit === exit ||
          (r.reward_context.session?.followed_reveal && r.stage === stage),
      ).length
    return {
      enabled,
      sessions: sessions.length,
      sessionDetails: {
        rounds_without_session: contexts.filter((a) => !a.session).length,
        sessions_with_island_opened: sessionsWith('opened_island'),
        sessions_with_another_start_from_harbour: sessionsWith('new_round_from_harbour'),
        sessions_with_a_start_after_reveal: sessionsWith('followed_reveal'),
        rounds_with_hidden_island: contexts.filter((a) => a.session?.visible === false).length,
        rounds_with_silent_island: contexts.filter((a) => a.session?.visible && !a.session.notifications)
          .length,
        chose_later: contexts.filter((a) => a.decoration_exit === 'later').length,
        stops_after_reveal: exits('STOPPED', 'stop'),
        skips_after_reveal: exits('SKIPPED', 'skip'),
      },
      rounds: sample.length,
      opened: proportion(contexts, (a) => a.child_opened_reward_screen),
      continued: proportion(contexts, (a) => a.continued_voluntarily_after_reward),
      selected: proportion(
        sample.filter((r) => r.reward_context.cosmetic_choice_offered != null),
        (r) =>
          r.reward_context.cosmetic_choice_selected
            ? true
            : r.reward_context.decoration_exit === 'later' ||
                r.observation.adventure_tags.includes('chose later')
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
