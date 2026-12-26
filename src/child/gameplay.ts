import { operators } from '../content/operators'
import type { Idea, Level, Round } from '../domain/types'

export const genres = {
  story: 'Story',
  opinion: 'Opinion',
  description: 'Description',
}
export const stretch = {
  story: 'What could happen next?',
  opinion: 'What example could show that?',
  description: 'What is one more detail?',
}

export function childIdeas(r: Round) {
  return r.raw_ideas.filter((i) => i.provenance === 'child')
}

export function pickAny(ideas: Idea[]) {
  const candidates = ideas.filter((i) => i.provenance === 'child')
  return candidates[Math.floor(Math.random() * candidates.length)]
}

export function elapsed(timing: Round['timing'], start: string | null, now: number) {
  if (!timing.enabled || !start || Date.parse(start) > now) return null
  let duration = now - Date.parse(start)
  for (const pause of timing.pause_intervals) {
    const from = Math.max(Date.parse(start), Date.parse(pause.start))
    duration -= Math.max(0, (pause.end ? Date.parse(pause.end) : now) - from)
  }
  return duration >= 0 ? duration : null
}

export function pauseTiming(round: Round, paused: boolean) {
  if (!round.timing.enabled) return
  const pauses = round.timing.pause_intervals
  const last = pauses.at(-1)
  if (paused && last?.end !== null) pauses.push({ start: new Date().toISOString(), end: null })
  if (!paused && last?.end === null) last.end = new Date().toISOString()
}

export function addIdea(r: Round, text: string, input: Idea['input_mode'], provenance: Idea['provenance']) {
  const idea = {
    idea_id: crypto.randomUUID(),
    text,
    input_mode: input,
    created_order: r.raw_ideas.length + 1,
    provenance,
    operator_tag: atBridge(r) ? undefined : r.cue_history.at(-1)?.operator,
  }
  if (provenance === 'child') {
    if (!childIdeas(r).length && r.timing.enabled) {
      r.timing.first_idea_latency_ms = elapsed(r.timing, r.timing.round_started_at, Date.now())
      r.timing.first_idea_latency_valid =
        r.timing.first_idea_latency_ms === null ? false : (r.timing.first_idea_latency_valid ?? true)
    }
    r.actions.push('idea_added')
    if (r.transfer_metrics) r.transfer_metrics.attempted = true
  }
  if (provenance === 'adult_content_help')
    r.assistance.adult_content_ideas_given = (r.assistance.adult_content_ideas_given ?? 0) + 1
  if (provenance === 'adult_strategy_prompt')
    r.assistance.adult_strategy_reminders = (r.assistance.adult_strategy_reminders ?? 0) + 1
  const modes = new Set([...r.raw_ideas.map((i) => i.input_mode), input])
  r.input_mode = modes.size > 1 ? 'mixed' : (input ?? 'child_typing')
  r.raw_ideas.push(idea)
}

export function setCue(r: Round, index: number, level: Level, requested: boolean) {
  const step = operators[r.genre].steps[index]
  const name = step.name.replaceAll('_', ' ')
  if (requested) {
    r.actions.push('clue_requested')
    r.ideas_before_first_requested_cue ??= childIdeas(r).length
  }
  if (level === 0) return
  const text = level === 1 ? genres[r.genre] : level === 2 ? name : name + ' · ' + step.question
  r.cue_history.push({
    operator: step.name,
    text,
    cue_level: level,
    automatic: !requested,
    requested_by_child: requested,
  })
}

export const currentStep = (r: Round) =>
  Math.max(
    0,
    operators[r.genre].steps.findIndex((step) => step.name === r.cue_history.at(-1)?.operator),
  )

export function atBridge(round: Round) {
  return (
    round.stage === 'GENERATION' &&
    !!round.bridge &&
    (round.bridge.child_ideas_before ?? 0) === childIdeas(round).length
  )
}

export function bridgeFrame(bridge: NonNullable<Round['bridge']>) {
  const person =
    bridge.route === 'self'
      ? 'you'
      : bridge.name.trim()
        ? bridge.name
        : bridge.route === 'observer'
          ? 'an observer'
          : bridge.route === 'book'
            ? 'the character'
            : 'a child'
  return (
    (bridge.known.trim() ? 'Think about “' + bridge.known + '”. ' : '') + 'What might ' + person + ' notice?'
  )
}
