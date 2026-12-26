import { CAUTION, type Family } from '../src/domain/types'
import { rebuild } from '../src/adventure'
import catalogue from '../src/content/cosmetics.json'
import { type Profile, Store, pageSize } from './repository'

export const version = '1.1.0'
export async function family(store: Store, p: Profile, page?: number) {
  // Only page zero carries unpaginated sections. Subsequent calls append
  // round rows to that snapshot. A full file export always includes every section.
  if (page != null && page > 0) {
    const rounds = await store.rounds(p.id, page)
    await store.same(p)
    return {
      profile_id: p.id,
      settings: p.settings,
      rounds: rounds.slice(0, pageSize),
      snapshot: p.version,
      more: rounds.length > pageSize,
      events: [],
      prompts: [],
      paper: [],
      adventure: p.adventure,
    }
  }
  const [rounds, events, prompts, paper] = await Promise.all([
    store.rounds(p.id, page),
    store.events(p.id),
    store.prompts(p.id),
    store.paper(p.id),
  ])
  const data: Family = {
    profile_id: p.id,
    settings: p.settings,
    rounds,
    events,
    adventure: rebuild(p.adventure, events),
    prompts,
    paper,
  }
  if (page != null) {
    await store.same(p)
    return {
      ...data,
      rounds: rounds.slice(0, pageSize),
      ...(rounds.length > pageSize ? { snapshot: p.version } : {}),
      more: rounds.length > pageSize,
    }
  }
  const { reviewedBank } = await import('./catalogue')
  const seen = await store.seen(p.id)
  const retained_round_ids = await store.deleted(p.id)
  await store.same(p)
  return {
    ...data,
    version,
    seen,
    retained_round_ids,
    catalogue_version: catalogue.version,
    bank_versions: Object.fromEntries(reviewedBank.map((t) => [t.prompt_id, t.prompt_version])),
    caution: CAUTION,
  }
}
