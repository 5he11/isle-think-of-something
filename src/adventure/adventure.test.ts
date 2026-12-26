import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import {
  initialAdventure,
  adventure_progression,
  explore,
  rebuild,
  choose,
  resetChoices,
  badgeRegistry,
  registry,
  type RewardEvent,
} from '.'
import rules from '../content/milestones.json'
import cosmetics from '../content/cosmetics.json'

const initial = initialAdventure(crypto.randomUUID())
const visit = {
  round_id: crypto.randomUUID(),
  prompt_seen: true,
  intentional_action: 'idea_added',
  genre: 'story',
  training_or_probe: 'training',
} as const
const ids = (es: RewardEvent[]) => es.map((e) => e.reward_event_id)
describe('Explorer Visits', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
  })
  afterEach(() => vi.useRealTimers())
  it('T09 T10 T11 Help then Stop counts like any visit. No action or exposure gives no visit.', () => {
    const a = explore(initial, visit, [])
    expect(adventure_progression({ ...visit, prompt_seen: false })).toBeNull()
    expect(
      adventure_progression({ ...visit, intentional_action: 'round_complete' }),
    ).toBeNull()
    for (const intentional_action of [
      'clue_requested',
      'strategy_selected',
      'information_needed',
      'skip',
      'stop',
    ] as const) {
      const b = explore(initial, { ...visit, intentional_action }, [])
      expect(b.events[0]).toMatchObject({
        reward_event_id: 'explorer_visit:' + visit.round_id,
        performance_contingent: false,
      })
      expect(b.state.unlocked_milestone_ids).toEqual(
        a.state.unlocked_milestone_ids,
      )
      expect(b.state.unique_eligible_visit_count).toBe(1)
    }
  })
  it('T12 T57 T58 multiple requests and Stop give two distinct commemorations and just one visit', () => {
    const events: RewardEvent[] = []
    let state = initial
    for (const intentional_action of [
      'clue_requested',
      'idea_added',
      'clue_requested',
      'skip',
      'stop',
      'stop',
    ] as const) {
      const d = explore(state, { ...visit, intentional_action }, ids(events))
      events.push(...d.events)
      state = d.state
    }
    expect(state.unique_eligible_visit_count).toBe(1)
    expect(state.badge_ids).toEqual([
      'FIRST_LANDING',
      'STORY_TRAVELLER',
      'CLUE_EXPLORER',
      'CHANGED_COURSE',
      'SAFE_STOP',
    ])
    expect(new Set(ids(events)).size).toBe(events.length)
  })
  it('T16 T39 ignores performance, time, outside help and transfer success', () => {
    const extra = {
      ...visit,
      raw_idea_count: 99,
      distinct_idea_count: 34,
      cue_level: 2,
      latency: 4000,
      quality: '',
      adult_help: 7,
      timing: { enabled: true },
      transfer_success: true,
    }
    expect(explore(initial, extra, [])).toEqual(explore(initial, visit, []))
  })
  it('T19 T20 T21 rejects predicates outside the nine experiences', () => {
    for (const bad of [
      { id: 'FAST_THINKER' },
      { predicate: 'raw_idea_count' },
      { predicate: 'distinct_idea_count' },
      { predicate: 'no_hints' },
      { quality: 1 },
    ]) {
      expect(
        badgeRegistry.safeParse([
          { ...registry[0], ...bad },
          ...registry.slice(1),
        ]).success,
      ).toBe(false)
    }
  })
  it('T24 T53 T64 catalogue is small, deterministic, permanent and reversible', () => {
    const ids = new Set()
    for (const pool of cosmetics.pools) {
      expect(pool.options.length).toBeLessThanOrEqual(3)
      expect(Object.keys(pool).sort()).toEqual([
        'id',
        'name',
        'options',
        'slot',
      ])
      for (const opt of pool.options) {
        expect(Object.keys(opt).sort()).toEqual(['id', 'name', 'symbol'])
        expect(ids.has(opt.id)).toBe(false)
        ids.add(opt.id)
      }
    }
    const a = explore(initial, visit, [])
    const offer = a.events.find(
      (e) => e.event_type === 'cosmetic_choice_offered',
    )!
    expect(offer.payload.pool).toBe('flag_symbols_v1')
    const first = choose(a.state, offer, 'shell', 'selection1')!
    expect(choose(first.state, offer, 'turtle', 'selection2')).toBeNull()
    const next = choose(first.state, offer, 'sun', 'selection3')!
    expect(next.state.cosmetic_equipped.harbour_flag).toBe('sun')
    expect(next.state.cosmetic_inventory).toEqual(['shell', 'sun'])
    expect(resetChoices(next.state).deferred_cosmetic_choices).toEqual([
      'flag_symbols_v1',
    ])
  })
  it('T25 T26 T27 T59 T60 fixed thresholds, seasons, no streak or lost world at 100 days', () => {
    let state = initial
    const all: RewardEvent[] = []
    const rng = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Unexpected randomness')
    })
    try {
      for (let n = 1; n <= 100; n++) {
        const d = explore(
          state,
          { ...visit, round_id: crypto.randomUUID() },
          [],
        )
        state = d.state
        all.push(...d.events)
        const expected = rules.milestones
          .filter((m) => n >= m.eligible_visit_threshold)
          .map((m) => m.id)
        for (let k = 1; k <= Math.floor((n - 55) / 12); k++)
          expected.push('season_' + k)
        expect(state.unlocked_milestone_ids).toEqual(expected)
        expect(state.unique_eligible_visit_count).toBe(n)
        if (n === 55) expect(state.current_chapter).toBe('main_complete')
        if (n >= 67) expect(state.current_chapter).toBe('island_seasons')
      }
    } finally {
      rng.mockRestore()
    }
    vi.advanceTimersByTime(100 * 86400000)
    expect(rebuild(state, all)).toEqual(state)
    const noBadges = rebuild(
      state,
      all.filter((e) => e.event_type !== 'badge_awarded'),
    )
    expect(noBadges.unique_eligible_visit_count).toBe(100)
    expect(noBadges.unlocked_milestone_ids).toEqual(
      state.unlocked_milestone_ids,
    )
    const config = {
      ...rules,
      reward_rules_version: '1.1.0',
      season_interval: 23,
    }
    const d = explore(
      state,
      { ...visit, round_id: crypto.randomUUID() },
      [],
      config,
    )
    expect(d.events[0].reward_rules_version).toBe('1.1.0')
    expect(d.state.unlocked_milestone_ids).toEqual(state.unlocked_milestone_ids)
  })
})
