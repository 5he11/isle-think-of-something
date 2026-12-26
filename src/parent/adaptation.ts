import type { Round, Level, Genre, Mode } from '../domain/types'

export const policy = {
  version: '1.0.0',
  reduceAfter: 3,
  increaseAfter: 2,
  inaccessibleAfter: 2,
  initial: 3,
} as const

export function firstIdeas(round: Round) {
  if (round.assistance.child_requested_hint_count === 0) return round.raw_idea_count
  return round.ideas_before_first_requested_cue
}

export function observed(r: Round) {
  return (
    r.stage === 'CHILD_COMPLETE' &&
    r.observation.assessed &&
    !r.observation.invalid &&
    !r.observation.interrupted &&
    !r.skips.prompt_skipped &&
    !r.skips.round_stopped_early
  )
}

// Recompute after a parent edits an observation or deletes a round. No device dates or game progression.
export function supportFor(
  rounds: Round[],
  genre: Genre,
  mode: Mode,
  override?: Level | null,
  threshold: number = policy.inaccessibleAfter,
) {
  if (override != null) return { level: override, reason: 'Parent override' }
  const relevant = rounds.filter(
    (r) =>
      r.genre === genre &&
      r.mode === mode &&
      r.training_or_probe !== 'transfer_probe' &&
      observed(r) &&
      !r.observation.distress,
  )
  let level: Level = policy.initial
  let reason = 'Initial support'
  let independent = 0,
    requested = 0,
    inaccessible = 0
  for (const r of relevant) {
    const before = firstIdeas(r)
    independent =
      !r.observation.inaccessible &&
      r.assistance.adult_content_ideas_given === 0 &&
      before != null &&
      before > 0
        ? independent + 1
        : 0
    requested = r.assistance.child_requested_hint_count > 0 && before === 0 ? requested + 1 : 0
    inaccessible = r.observation.inaccessible ? inaccessible + 1 : 0
    if (requested >= policy.increaseAfter || inaccessible >= threshold) {
      level = Math.min(3, level + 1) as Level
      reason =
        inaccessible >= threshold
          ? 'Repeated topic access difficulties'
          : 'Two early clue requests in successive observations'
    } else if (independent >= policy.reduceAfter) {
      level = Math.max(0, level - 1) as Level
      reason = 'Three starts before a requested clue without adult content help'
    } else continue
    requested = independent = inaccessible = 0
  }
  return { level, reason }
}
