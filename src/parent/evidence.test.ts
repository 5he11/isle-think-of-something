import { describe, it, expect } from 'vitest'
import { CAUTION, defaultSettings, newRound, updateRound, type Round } from '../domain/types'
import { bank } from '../content/prompts'
import { supportFor } from './adaptation'
import { learning, engagement, proportion } from './assessment'
import { comparisonCaution, copyForChatGPT, exportRecords, sensitivePatterns, oneRound } from './exports'
import { checkImport } from './Prompts'

function make() {
  const r = newRound(
    {
      profile_id: crypto.randomUUID(),
      settings: defaultSettings,
      seen: [],
      support: {},
      prompts: [],
      adventure: null,
      resume: null,
    },
    bank[0],
    'idea_basket',
  )
  r.observation.assessed = true
  r.assistance.adult_content_ideas_given = 0
  r.raw_ideas.push({
    idea_id: crypto.randomUUID(),
    created_order: 1,
    text: ' Mia “says”\n  hello ✓ ',
    provenance: 'child',
  })
  r.stage = 'CHILD_COMPLETE'
  return updateRound(r)
}
const support = (rounds: Round[]) => supportFor(rounds, 'story', 'idea_basket').level
const independent = () => [make(), make(), make()]

describe('Support and learning evidence', () => {
  it('T17 support ignores the island, timing and automatic questions', () => {
    const history = independent()
    expect(support(history)).toBe(2)
    for (const r of history) {
      r.reward_context.adventure_chapter_after = 'observatory'
      r.reward_context.reward_system_enabled = false
      r.reward_context.badge_events = ['badge_awarded:FIRST_LANDING']
      r.reward_context.cosmetic_choice_selected = 'circles'
      r.reward_context.reward_event_ids = ['explorer_visit:' + r.round_id]
      r.timing.enabled = true
      r.timing.first_idea_latency_ms = 458
      r.cue_history.push({ cue_level: 3, requested_by_child: false, automatic: true })
    }
    expect(support(history)).toBe(2)
    expect(supportFor(history, 'story', 'idea_basket', 0).level).toBe(0)
    expect(supportFor(history, 'opinion', 'idea_basket').level).toBe(3)
    expect(supportFor(history, 'story', 'context_bridge').level).toBe(3)
    expect(support(Array(16).fill(make()))).toBe(0)
  })
  it('excludes incomplete, unassessed and distressed observations', () => {
    const r = make()
    const candidates: Round[] = [
      { ...r, stage: 'STOPPED' },
      { ...r, stage: 'SKIPPED' },
      { ...r, training_or_probe: 'transfer_probe' },
      { ...r, observation: { ...r.observation, assessed: false } },
      { ...r, observation: { ...r.observation, distress: true } },
      { ...r, assistance: { ...r.assistance, adult_content_ideas_given: null } },
      { ...r, assistance: { ...r.assistance, adult_content_ideas_given: 1 } },
    ]
    for (const c of candidates) expect(support([c, c, c])).toBe(3)
  })
  it('requests before ideas and repeated access difficulties increase support', () => {
    const r = make()
    r.assistance.child_requested_hint_count = 1
    r.ideas_before_first_requested_cue = 0
    expect(support([...independent(), r])).toBe(2)
    expect(support([...independent(), r, r])).toBe(3)
    expect(support([r, r, r])).toBe(3)
    const hard = make()
    hard.observation.inaccessible = true
    expect(supportFor([...independent(), hard, hard], 'story', 'idea_basket', null, 3).level).toBe(2)
    expect(supportFor([...independent(), hard, hard, hard], 'story', 'idea_basket', null, 3).level).toBe(3)
  })
  it('C06 differentiates missing observations and observed zero, preserving initial support', () => {
    expect(proportion([], () => false).percent).toBeNull()
    expect(proportion([false, null], (v) => v)).toEqual({ yes: 0, n: 1, missing: 1, percent: 0 })
    const r = make(),
      s = make()
    s.assistance.adult_content_ideas_given = null
    s.initial_cue_level = 0
    const metrics = learning([r, s])
    expect(metrics.initialSupport).toEqual({ 0: 1, 3: 1 })
    expect(metrics.rates['No adult content suggestions']).toEqual({
      yes: 1,
      n: 1,
      percent: 100,
      missing: 1,
    })
    expect(engagement([r, s])[0].pressure.percent).toBeNull()
    expect(engagement([r, s])[1].rounds).toBe(0)
  })
})

describe('Parent exports', () => {
  it('C06 compares starting support within each activity and ignores excluded observations', () => {
    const first = make()
    const second = make()
    const interrupted = make()
    interrupted.observation.interrupted = true
    second.initial_cue_level = 0
    const periods = [
      { name: 'Baseline', start: '', end: '', rounds: [first] },
      { name: 'Comparison', start: '', end: '', rounds: [second, interrupted] },
    ]
    expect(comparisonCaution(periods.slice(0, 1))).toBe('')
    const caution = comparisonCaution(periods)
    expect(caution).toContain('baseline 3, comparison 0')
    expect(caution).toContain('No rounds match on starting support')
    for (const format of ['csv', 'md', 'json'] as const)
      expect(exportRecords(periods, format)).toContain(caution)

    // The same support number in a different activity is not a match.
    second.mode = 'context_bridge'
    second.initial_cue_level = 3
    expect(comparisonCaution(periods)).toContain('no combination')
    interrupted.observation.interrupted = false
    expect(comparisonCaution(periods)).toContain('Only some starting conditions')
    second.mode = first.mode
    expect(comparisonCaution(periods)).toBe('')
  })
  it('T48 T49 T65 all formats preserve adventure context, caution and missing fields', () => {
    const r = make()
    r.prompt_text = '=2+2 "quoted"'
    r.parent_observation = '   @example'
    r.reward_context.reward_related_parent_observation = 'A calm stop'
    r.reward_context.decoration_exit = 'later'
    r.reward_context.session = {
      id: crypto.randomUUID(),
      opened_island: true,
      new_round_from_harbour: false,
      followed_reveal: false,
      visible: true,
      notifications: false,
    }
    r.reward_context.milestone_unlocked_this_round = ['first_landing']
    const periods = [{ name: 'Period', start: '', end: '', rounds: [r] }]
    const csv = exportRecords(periods, 'csv'),
      md = exportRecords(periods, 'md'),
      json = exportRecords(periods, 'json')
    expect(JSON.parse(json).periods[0].rounds[0]).toEqual(r)
    expect(md).toContain(r.raw_ideas[0].text)
    expect(csv).toContain("'=2+2")
    expect(csv).toContain("'   @example")
    for (const output of [md, json, csv]) {
      expect(output).toContain(CAUTION)
      expect(output).toContain(oneRound)
      for (const key of Object.keys(r.reward_context)) expect(output).toContain(key)
      expect(output).toContain('A calm stop')
    }
    r.raw_ideas.push({
      provenance: 'adult_content_help',
      idea_id: crypto.randomUUID(),
      created_order: 2,
      text: 'adult input',
    })
    const text = copyForChatGPT(r)
    expect(text).toContain('Decoration exit:\nlater')
    expect(text).toContain(r.reward_context.session.id)
    expect(text).toContain('RAW CHILD IDEAS:\n1. ' + r.raw_ideas[0].text)
    expect(text).toContain('adult_content_help — adult input')
    expect(text).toContain(CAUTION)
    expect(text).toContain(oneRound)
    expect(text).not.toContain('\nJSON\n')
    expect(copyForChatGPT(r, 'H', true)).toContain('\nJSON\n')
  })
  it('warns locally for possible personal information, ignoring machine identifiers', () => {
    expect(sensitivePatterns('person@example.test +64 21 555 1234, 12 Orchard Road')).toEqual([
      'email address',
      'phone number',
      'street address',
    ])
    expect(sensitivePatterns(crypto.randomUUID() + ' 2000-01-01T12:34:56.000Z')).toEqual([])
  })
  it('blocks malformed, conflicting and unsafe topic imports', () => {
    const p = { ...bank[0], prompt_id: 'test1' }
    expect(checkImport([p], []).errors).toEqual([])
    expect(checkImport([p, p], []).errors.length).toBe(1)
    expect(checkImport([p], [p]).errors.length).toBe(1)
    expect(checkImport([{ ...p, prompt_version: '1.0.1' }], [p]).errors).toEqual([])
    expect(
      checkImport([{ ...p, prompt_version: '1.0.1', training_or_probe: 'transfer_probe' }], [p]).errors
        .length,
    ).toBe(1)
    expect(checkImport([{}, bank[0], { ...p, contains_harm: true }], []).errors.length).toBe(3)
  })
})

it('T63 observations never introduce a hidden product target', () => {
  const source = import.meta.glob(['../**/*.{ts,tsx}', '../../worker/**/*.ts', '!**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  expect(Object.keys(source).length).toBeGreaterThan(10)
  const forbidden = [
    'retention score',
    'session length target',
    'engagement score',
    'daily active streak',
    'reward conversion',
  ]
  for (const [path, content] of Object.entries(source)) {
    for (const phrase of forbidden) expect(String(content), path).not.toContain(phrase.replaceAll(' ', '_'))
  }
})

it('parent grouping and ungrouping preserve raw spelling, exact count and order', () => {
  const r = make()
  const words = ['  bird', 'BIRD', 'feathered visitor', 'tiny wings', 'branch']
  r.raw_ideas = words.map((text, i) => ({
    text,
    provenance: 'child',
    created_order: i + 1,
    idea_id: crypto.randomUUID(),
  }))
  const ungrouped = updateRound(r)
  const group = ungrouped.raw_ideas.slice(0, 4).map((i) => i.idea_id)
  const reviewed = updateRound({ ...ungrouped, parent_semantic_duplicate_groups: [group] })
  expect(reviewed.raw_idea_count).toBe(5)
  expect(reviewed.automatic_exact_distinct_count).toBe(4)
  expect(reviewed.distinct_idea_count).toBe(2)
  const reverted = updateRound({ ...reviewed, parent_semantic_duplicate_groups: [] })
  expect(reverted.distinct_idea_count).toBe(4)
  expect(reverted.raw_ideas.map((i) => i.text)).toEqual(words)
})

it('compares the three measured samples from the guide with their recorded denominators', () => {
  for (const [month, starts] of [5, 7, 9].entries()) {
    const measured = Array.from({ length: 12 }, (_, i) => {
      const r = make()
      r.training_or_probe = 'measured'
      r.assistance.adult_content_ideas_given = i < [6, 9, 10][month] ? 0 : 1
      if (i >= starts) {
        r.cue_history.push({ cue_level: 3, requested_by_child: true, automatic: false })
        r.ideas_before_first_requested_cue = 0
      }
      if (i < 6) {
        r.mode = 'context_bridge'
        r.perspective_used = 'third_person_character'
        r.bridge = { known: 'pet', name: 'Fictional', route: 'character', child_ideas_before: 0 }
      }
      if (i < 4) {
        r.optional_offline_writing = {
          attempted: true,
          started_without_content_prompt: i <= month,
          child_used_game_plan: false,
          adult_content_prompts_count: null,
          child_generated_plan_notes: null,
        }
      }
      return updateRound(r)
    })
    const { rates } = learning(measured)
    expect(rates['Ideas before a requested clue']).toMatchObject({ n: 12, yes: starts })
    expect(rates['No adult content suggestions']).toMatchObject({ n: 12, yes: [6, 9, 10][month] })
    expect(rates['Independent paper start without a plan']).toMatchObject({ n: 4, yes: month + 1 })
    const portal = measured
      .slice(0, 6)
      .map((r, i) => updateRound({ ...r, raw_ideas: i < month + 3 ? make().raw_ideas : [] }))
    expect(learning(portal).rates['Ideas after third-person framing']).toMatchObject({
      n: 6,
      yes: month + 3,
    })
    const probes = measured.slice(0, 4).map((r, i) => ({
      ...r,
      training_or_probe: 'transfer_probe' as const,
      transfer_metrics: {
        novel_prompt: true,
        attempted: true,
        completed_without_adult_content_help: null,
        support_level_used: r.highest_support_used,
        ideas_before_first_requested_cue: null,
      },
      assistance: { ...r.assistance, adult_content_ideas_given: i <= month ? 0 : 1 },
    }))
    expect(learning(probes).rates['Fresh topic attempted without adult suggestions']).toMatchObject({
      n: 4,
      yes: month + 1,
    })
  }
})

it('T49 the same round in two periods is still one observation in all formats', () => {
  const r = make()
  const periods = ['Baseline', 'Comparison'].map((name) => ({ name, start: '', end: '', rounds: [r] }))
  for (const format of ['json', 'csv', 'md'] as const) {
    const output = exportRecords(periods, format)
    expect(output).toContain(oneRound)
    expect(output).toContain('Some rounds occur in both periods.')
  }
  const empty = periods.map((p) => ({ ...p, rounds: [] }))
  expect(exportRecords(empty, 'json')).not.toContain(oneRound)
  expect(exportRecords(empty, 'md')).toContain('Records included — 0')
  expect(exportRecords(empty, 'csv')).toContain('Baseline')
})

it('T48 a new adventure observation is retained in the plain-text copy without JSON', () => {
  const r = make()
  r.reward_context = Object.assign({}, r.reward_context, { new_observation: 'Synthetic event' })
  expect(copyForChatGPT(r)).toContain('new observation:\nSynthetic event')
})

it('C06 Story Portal counts new child ideas after the selected frame only', () => {
  const rows = [make(), make(), make()]
  for (const r of rows) {
    r.mode = 'context_bridge'
    r.perspective_used = 'third_person_character'
    r.bridge = { known: 'pet', name: 'Fictional', route: 'character' }
  }
  rows[0].bridge!.child_ideas_before = 0
  rows[1].bridge!.child_ideas_before = 1
  // The third observation predates bridge order recording.
  const rate = learning(rows).rates['Ideas after third-person framing']
  expect(rate).toEqual({ yes: 1, n: 2, missing: 1, percent: 50 })
})

it('C06 linked paper starts count separate plans, unknown outcomes and independent attempts', () => {
  const rows = [make(), make(), make()]
  rows.forEach((r, i) => {
    r.optional_offline_writing.child_used_game_plan = i !== 0
    r.optional_offline_writing.started_without_content_prompt = i === 0
    r.optional_offline_writing.attempted = i === 2 ? null : true
  })
  const { rates } = learning(rows)
  expect(rates['Independent paper start with a plan']).toEqual({ yes: 0, n: 1, percent: 0, missing: 1 })
  expect(rates['Independent paper start without a plan']).toEqual({
    yes: 1,
    n: 1,
    percent: 100,
    missing: 0,
  })
})

it('#32 Groups starts, skips and exits separately from voluntary continuation and pressure', () => {
  const a = make(),
    b = make(),
    c = make(),
    d = make()
  const first = {
    id: crypto.randomUUID(),
    opened_island: true,
    new_round_from_harbour: false,
    followed_reveal: false,
    visible: true,
    notifications: true,
  }
  a.reward_context.session = first
  a.reward_context.decoration_exit = 'later'
  b.reward_context.session = { ...first, new_round_from_harbour: true, followed_reveal: true }
  b.stage = 'SKIPPED'
  c.reward_context.session = {
    ...first,
    id: crypto.randomUUID(),
    opened_island: false,
    notifications: false,
  }
  c.observation.interrupted = true
  d.reward_context.session = {
    ...first,
    id: crypto.randomUUID(),
    visible: false,
    notifications: false,
    opened_island: false,
  }
  d.reward_context.reward_system_enabled = false
  const [on, off] = engagement([a, b, c, d])
  expect(on.sessions).toBe(2)
  expect(on.sessionDetails).toMatchObject({
    sessions_with_another_start_from_harbour: 1,
    sessions_with_island_opened: 1,
    rounds_with_silent_island: 1,
    chose_later: 1,
    skips_after_reveal: 1,
  })
  expect(off.sessionDetails.rounds_with_hidden_island).toBe(1)
  expect(on.continued.n).toBe(0)
  expect(on.pressure.n).toBe(0)
  a.reward_context.continued_voluntarily_after_reward = true
  expect(engagement([a, b, c, d])[0].continued).toMatchObject({ n: 1, yes: 1 })
})
