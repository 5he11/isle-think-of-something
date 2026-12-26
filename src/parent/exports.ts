import { CAUTION, roundSchema, type Round } from '../domain/types'
import { observed } from './adaptation'

export const oneRound =
  'This is one observational round. Do not infer diagnosis, intelligence, creativity level or improvement from one record. Compare patterns across repeated similar and novel prompts.'
export const limitations =
  'Small samples, different starting support, topics, adult help and missing observations limit comparisons. Extend the period if useful. These observations cannot establish causes or diagnose a child.'
export const analysisRequest =
  "Review these longitudinal observations of a primary-school child's pre-writing activities. Identify patterns in independent idea generation, hypothetical entry, generation before selection, instructional support and transfer to ordinary writing. Account for topic familiarity, initial support and adult assistance. Identify possible improvement, evidence that remains inconclusive and suggestions for the next four weeks. Do not diagnose the child, assign an overall ability score or interpret adventure progression as learning improvement."

// Ignore machine identifiers and dates to avoid routine false alarms.
export function sensitivePatterns(text: string) {
  const sample = text
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, ' ')
    .replace(/\b\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?Z)?/g, ' ')
  return [
    [/[^\s@"<>]{1,100}@[^\s@"<>]{1,200}\.[^\s@"<>]+/.test(sample), 'email address'],
    [/(?:\+?\d[ ().-]*){7,15}\d/.test(sample), 'phone number'],
    [
      /\b\d{1,6}[a-z]?\s+(?:[\p{L}.'’-]+\s+){1,6}(?:street|st|road|rd|lane|ln|drive|dr|avenue|ave|close|crescent|terrace|place|pl|way|court|ct|boulevard|blvd|gardens|grove)\b/iu.test(
        sample,
      ),
      'street address',
    ],
  ]
    .filter(([found]) => found)
    .map(([, label]) => String(label))
}

export function valueText(value: unknown): string {
  if (value == null) return 'Not recorded'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.length ? value.map(valueText).join('\n') : 'None recorded'
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => k.replaceAll('_', ' ') + ' — ' + valueText(v))
      .join('\n')
  return String(value)
}

export const prettyJSON = (data: unknown) => JSON.stringify(data, null, 2)

// Keep the established headings and include new observation fields in plain-text previews.
const rewardLabels: Record<string, string> = {
  reward_system_enabled: 'Reward system enabled',
  reward_rules_version: 'Reward rules version',
  reward_schema_version: 'Reward schema version',
  adventure_chapter_before: 'Adventure chapter before',
  adventure_chapter_after: 'Adventure chapter after',
  eligible_participation_event: 'Eligible Explorer Visit',
  reward_event_ids: 'Reward event IDs',
  milestone_unlocked_this_round: 'Milestone unlocked',
  badge_events: 'Badges',
  cosmetic_choice_offered: 'Cosmetic choice offered',
  cosmetic_choice_selected: 'Cosmetic selected',
  decoration_exit: 'Decoration exit',
  session: 'Island session',
  child_opened_reward_screen: 'Opened reward screen',
  continued_voluntarily_after_reward: 'Continued voluntarily',
  reward_related_parent_observation: 'REWARD-RELATED PARENT OBSERVATION',
}

export function copyForChatGPT(r: Round, pseudonym = 'H', withJSON = false) {
  const { assistance: help, reward_context: a } = r
  const contextKeys = new Set([...Object.keys(rewardLabels), ...Object.keys(a)])
  const context = Array.from(contextKeys, (key, index): [string, unknown] => [
    (index === 0 ? 'ADVENTURE CONTEXT:\n' : '') + (rewardLabels[key] ?? key.replaceAll('_', ' ')),
    Reflect.get(a, key),
  ])
  const fields: [string, unknown][] = [
    ['Pseudonym', pseudonym],
    ['Schema', r.schema_version],
    ['Round ID', r.round_id],
    ['Date', r.local_date],
    ['Genre', r.genre],
    ['Mode', r.mode],
    ['Round type', r.training_or_probe],
    ['Prompt', r.prompt_text],
    ['Prompt version', r.prompt_version],
    ['Prompt seen before', r.prompt_seen_before],
    ['Topic familiarity', r.topic_familiarity],
    ['Hypothetical distance', r.hypothetical_distance_start],
    ['Perspective', r.perspective_used],
    ['Input mode', r.input_mode],
    ['Initial cue level', r.initial_cue_level],
    ['Highest support used', r.highest_support_used],
    ['Ideas before first requested cue', r.ideas_before_first_requested_cue],
    [
      'RAW CHILD IDEAS',
      r.raw_ideas.filter((i) => i.provenance === 'child').map((i, n) => n + 1 + '. ' + i.text),
    ],
    [
      'OTHER INPUTS AND THEIR SOURCES',
      r.raw_ideas.filter((i) => i.provenance !== 'child').map((i) => i.provenance + ' — ' + i.text),
    ],
    ['BRIDGE', r.bridge],
    ['GAME FRAMES', r.game_supplied_content],
    ['STRATEGY CHOICES', r.strategy_taps],
    ['CUE HISTORY', r.cue_history],
    ['Raw idea count', r.raw_idea_count],
    ['Exact distinct count', r.automatic_exact_distinct_count],
    ['Parent-reviewed groups by idea ID', r.parent_semantic_duplicate_groups],
    ['Distinct idea count', r.distinct_idea_count],
    ['Distinct-count method', r.distinct_count_method],
    ['SELECTION', r.selection],
    [
      'Selected words',
      r.raw_ideas.filter((i) => r.selection.selected_idea_ids.includes(i.idea_id)).map((i) => i.text),
    ],
    ['Optional stretch', r.stretch],
    ['ASSISTANCE:\nAdult content ideas', help.adult_content_ideas_given],
    ['Adult strategy reminders', help.adult_strategy_reminders],
    ['Child requested hints', help.child_requested_hint_count],
    ['STOP / SKIP', r.skips],
    ['TRANSFER', r.transfer_metrics],
    ['OFFLINE WRITING', r.optional_offline_writing],
    ...context,
    ['PARENT OBSERVATION', r.parent_observation],
    ['OBSERVATION DETAILS', r.observation],
    ['MISSING DATA', r.missing_data],
    ['CAUTION', CAUTION + '\n\n' + oneRound],
  ]
  return (
    'ISLE THINK OF SOMETHING! ROUND RECORD\n\n' +
    fields.map(([key, val]) => key + ':\n' + valueText(val)).join('\n\n') +
    (withJSON ? '\n\nJSON\n' + prettyJSON(roundSchema.parse(r)) : '')
  )
}

export type Period = { name: string; start: string; end: string; rounds: Round[]; summary?: unknown }
export type Format = 'json' | 'md' | 'csv'

function csvCell(value: unknown) {
  let text = typeof value === 'string' ? value : JSON.stringify(value ?? null)
  // Quoting alone does not stop spreadsheet formula evaluation.
  if (/^[\s\uFEFF]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

// Keep Markdown links, HTML and literal fence characters inert when rendering a record.
function block(value: unknown) {
  const text = typeof value === 'string' ? value : prettyJSON(value)
  const fence = '~'.repeat(
    (text.match(/~+/g) ?? []).reduce((size, run) => Math.max(size, run.length + 1), 3),
  )
  return '\n' + fence + '\n' + text + '\n' + fence + '\n'
}

// Use the same sample as the learning panel. A stopped or unassessed round
// must never make two different starting conditions look comparable.
export function comparisonCaution(periods: Period[]) {
  if (periods.length !== 2) return ''
  const [a, b] = periods.map(({ rounds }) => rounds.filter(observed))
  if (!a.length || !b.length)
    return 'Comparing learning requires completed, assessed rounds in both periods. Check the filters and dates or include more observations.'

  const activity = (r: Round) => [r.training_or_probe, r.genre, r.mode].join('/')
  const supported = (r: Round) => activity(r) + '/' + r.initial_cue_level
  const shared = (key: (r: Round) => string) => {
    const keys = new Set(a.map(key))
    return new Set(b.map(key).filter((k) => keys.has(k)))
  }
  if (!shared(activity).size)
    return 'The assessed rounds have no combination of round type, genre and activity in common. Choose similar activities before comparing learning.'
  const matches = shared(supported)
  const levels = (records: Round[]) =>
    [...new Set(records.map((r) => r.initial_cue_level))].sort().join(', ')
  const support =
    'Starting support in assessed rounds — baseline ' + levels(a) + ', comparison ' + levels(b) + '.'
  if (!matches.size)
    return (
      support +
      ' No rounds match on starting support for the same round type, genre and activity. Compare like starting conditions before interpreting a change.'
    )
  if ([...a, ...b].some((r) => !matches.has(supported(r))))
    return (
      support +
      ' Only some starting conditions appear in both periods. Filter by round type, genre, activity and starting support to compare similar rounds.'
    )
  return ''
}

export function reportCaution(periods: Period[]) {
  const ids = periods.flatMap((p) => p.rounds.map((r) => r.round_id))
  const unique = new Set(ids).size
  const warnings = [CAUTION, limitations]
  const comparison = comparisonCaution(periods)
  if (comparison) warnings.push(comparison)
  if (unique === 1) warnings.push(oneRound)
  if (unique < ids.length)
    warnings.push(
      'Some rounds occur in both periods. Compare separate dates before interpreting any differences.',
    )
  return warnings.join(' ')
}

export function exportRecords(periods: Period[], format: Format, pseudonym = 'H') {
  const note = reportCaution(periods)
  const header = { report_version: '1.0.0', pseudonym, interpretation_caution: note }
  if (format === 'json') {
    periods.forEach((p) => p.rounds.forEach((r) => roundSchema.parse(r)))
    return prettyJSON({ ...header, periods })
  }
  if (format === 'csv') {
    const rows = periods.flatMap(({ name, start, end, rounds, summary }) =>
      (rounds.length ? rounds : [null]).map((round) => ({
        ...header,
        period: name,
        start,
        end,
        summary: summary ?? null,
        ...round,
        interpretation_caution: note,
      })),
    )
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    return [columns, ...rows.map((row) => columns.map((column) => Reflect.get(row, column)))]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n')
  }
  const results = ['# Isle Think of Something! • Parent report', 'Pseudonym' + block(pseudonym), note]
  for (const p of periods) {
    results.push(
      '## ' + p.name,
      (p.start || 'First record') + ' to ' + (p.end || 'latest record'),
      'Records included — ' + p.rounds.length,
    )
    if (p.summary) results.push('### Observations' + block(p.summary))
    for (const { reward_context, ...round } of p.rounds) {
      results.push('### Round • ' + round.local_date, 'Prompt' + block(round.prompt_text))
      for (const i of round.raw_ideas) results.push(i.created_order + '. ' + i.provenance + block(i.text))
      results.push('#### Learning record' + block(round), '#### Adventure context' + block(reward_context))
    }
  }
  return results.join('\n\n')
}
export const deletionNotice =
  'D1 recovery may retain historical records for seven days. Downloaded files stay under your control. Restoring an earlier backup can bring deleted records back.'
