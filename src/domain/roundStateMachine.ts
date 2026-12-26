import type { Stage } from './types'

const routes = {
  IDLE: { open: 'ISLAND_HOME' },
  ISLAND_HOME: { start: 'MODE_SELECT', setup: 'PARENT_SETUP_OPTIONAL', review: 'PARENT_REVIEW_OPTIONAL' },
  MODE_SELECT: { chooseMode: 'GENRE_SELECT' },
  GENRE_SELECT: { chooseGenre: 'PROMPT_SELECT_OR_DRAW' },
  PROMPT_SELECT_OR_DRAW: { expose: 'FAMILIARITY_CHECK_OPTIONAL' },
  FAMILIARITY_CHECK_OPTIONAL: { bridge: 'CONTEXT_BRIDGE_OPTIONAL', generate: 'GENERATION' },
  CONTEXT_BRIDGE_OPTIONAL: { generate: 'GENERATION' },
  GENERATION: { clue: 'GENERATION_CUE', done: 'SELECTION', bridge: 'CONTEXT_BRIDGE_OPTIONAL' },
  GENERATION_CUE: { dismissClue: 'GENERATION', done: 'SELECTION' },
  SELECTION: { select: 'OPTIONAL_STRETCH', finish: 'CHILD_COMPLETE', paper: 'OPTIONAL_OFFLINE_CHECK' },
  OPTIONAL_STRETCH: {
    changeSelection: 'SELECTION',
    finish: 'CHILD_COMPLETE',
    paper: 'OPTIONAL_OFFLINE_CHECK',
  },
  OPTIONAL_OFFLINE_CHECK: { finish: 'CHILD_COMPLETE' },
  CHILD_COMPLETE: { commit: 'REWARD_COMMIT' },
  REWARD_COMMIT: { reveal: 'REWARD_REVEAL_OPTIONAL' },
  SKIPPED: { anotherPrompt: 'PROMPT_SELECT_OR_DRAW' },
  PARENT_REVIEW_OPTIONAL: { export: 'EXPORT_OPTIONAL' },
} as const satisfies Partial<Record<Stage, Record<string, Stage>>>
type RouteKeys<T> = T extends unknown ? keyof T : never
export type Event = RouteKeys<(typeof routes)[keyof typeof routes]> | 'stop' | 'skip' | 'home'
export function transition(stage: Stage, event: Event): Stage {
  if (event === 'stop') return 'STOPPED'
  if (event === 'home') return 'ISLAND_HOME'
  if (stage === 'STOPPED') return stage
  if (event === 'skip') return 'SKIPPED'
  const table: Partial<Record<Stage, Partial<Record<Event, Stage>>>> = routes
  return table[stage]?.[event] ?? stage
}
