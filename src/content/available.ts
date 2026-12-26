import type { Prompt } from './prompts'
export function availablePrompts(
  prompts: Prompt[],
  mode: string,
  genre: string,
  pool: string,
  seen: string[],
) {
  const exposed = new Set(seen)
  return prompts.filter(
    (p) =>
      p.review_status === 'approved' &&
      p.genre === genre &&
      p.training_or_probe === pool &&
      p.mode_compatibility.some((m) => m === mode) &&
      (pool !== 'transfer_probe' || !exposed.has(p.prompt_id)),
  )
}
