import type { Prompt } from './prompts'
import type { Round } from '../domain/types'

export type PromptObservation = Pick<
  Round,
  'prompt_id' | 'prompt_version' | 'topic_familiarity' | 'perspective_used'
>

type PromptFilters = {
  genre: string
  mode: string
  pool: string
  tag: string
  age_band: Prompt['age_band']
  knowledge: Prompt['knowledge_requirement']
  distance: Prompt['hypothetical_distance_default']
  setting: 'fiction' | 'realistic' | 'unspecified'
  imaginative: boolean
  seen: boolean
  familiarity: Round['topic_familiarity']
  perspective: Round['perspective_used']
}

// Exposure belongs to a stable prompt ID. The child's own answers describe
// the version they encountered, never what we presume they know about an edit.
export function indexPrompts(prompts: Prompt[], seen: string[], observations: PromptObservation[] = []) {
  const exposed = new Set(seen)
  const answers = new Map<string, PromptObservation>()
  const key = (p: Pick<Prompt, 'prompt_id' | 'prompt_version'>) => p.prompt_id + ':' + p.prompt_version
  for (const record of observations) {
    exposed.add(record.prompt_id)
    answers.set(key(record), record)
  }

  const fields = new Map<string, Set<Prompt>>()
  const eligible = prompts.filter(
    (p) =>
      p.review_status === 'approved' &&
      (p.training_or_probe !== 'transfer_probe' || !exposed.has(p.prompt_id)),
  )
  for (const p of eligible) {
    function add<K extends keyof PromptFilters>(field: K, value: PromptFilters[K]) {
      const id = field + ':' + value
      let rows = fields.get(id)
      if (!rows) fields.set(id, (rows = new Set()))
      rows.add(p)
    }
    add('genre', p.genre)
    add('pool', p.training_or_probe)
    add('age_band', p.age_band)
    add('knowledge', p.knowledge_requirement)
    add('distance', p.hypothetical_distance_default)
    add(
      'setting',
      p.tags.includes('fiction') ? 'fiction' : p.tags.includes('realistic') ? 'realistic' : 'unspecified',
    )
    add('imaginative', p.knowledge_requirement === 'imaginative')
    add('seen', exposed.has(p.prompt_id))
    for (const tag of p.tags) add('tag', tag)
    for (const mode of p.mode_compatibility) add('mode', mode)
    const answersForVersion = answers.get(key(p))
    if (answersForVersion) {
      add('familiarity', answersForVersion.topic_familiarity)
      add('perspective', answersForVersion.perspective_used)
    }
  }
  return (filters: Partial<PromptFilters>) => {
    const groups = Object.entries(filters)
      .filter(([, v]) => v !== undefined)
      .map(([field, value]) => fields.get(field + ':' + value))
    return eligible.filter((p) => groups.every((set) => set?.has(p)))
  }
}

export function availablePrompts(
  prompts: Prompt[],
  mode: string,
  genre: string,
  pool: string,
  seen: string[],
) {
  return indexPrompts(prompts, seen)({ mode, genre, pool })
}
