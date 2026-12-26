import story from '../src/content/prompts.story.json'
import opinion from '../src/content/prompts.opinion.json'
import description from '../src/content/prompts.description.json'
import type { Prompt } from '../src/content/prompts'

// The immutable release files are checked against the full safety schema in
// content and Worker tests. A parent must also approve this pack. Never accept
// imported or D1 content here: those rows always run the full schema on load.
const pack = [...story, ...opinion, ...description] as Prompt[]
export const reviewedBank = pack.map((p): Prompt => ({
  ...p,
  review_status: 'approved',
}))
export const reviewedById = new Map(reviewedBank.map((p) => [p.prompt_id, p]))
