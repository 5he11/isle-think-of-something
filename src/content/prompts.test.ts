import { indexPrompts } from './available'
import { describe, expect, it } from 'vitest'
import { approvedPrompts, availablePrompts, bank, isSafePrompt, pressureWords, promptSchema } from './prompts'
import { categories, operators } from './operators'

describe('Private topics', () => {
  const approved = approvedPrompts(true)
  it('C06: has 100 distinct topics per genre in disjoint 60/20/20 pools, requiring human review', () => {
    expect(approvedPrompts(false)).toEqual([])
    expect(bank.every((p) => p.review_status === 'pending')).toBe(true)
    expect(new Set(bank.map((p) => p.prompt_id)).size).toBe(300)
    expect(new Set(bank.map((p) => p.prompt_text)).size).toBe(300)
    expect(approved.every(isSafePrompt)).toBe(true)
    for (const genre of Object.keys(operators)) {
      for (const pool of ['training', 'measured', 'transfer_probe']) {
        const topics = availablePrompts(approved, 'idea_basket', genre, pool, [])
        expect(topics).toHaveLength(pool === 'training' ? 60 : 20)
        expect(
          topics.every((t) => t.mode_compatibility.includes('context_bridge') === (genre === 'story')),
        ).toBe(true)
      }
    }
  })
  it('T33: rejects unsafe and unreviewed prompts', () => {
    for (const key of [
      'contains_harm',
      'contains_death',
      'contains_injury',
      'contains_loss',
      'contains_bullying',
      'contains_fear',
      'first_person_requirement',
    ]) {
      expect(isSafePrompt({ ...approved[0], [key]: true })).toBe(false)
    }
    expect(isSafePrompt({ ...approved[0], safe_for_default_bank: false })).toBe(false)
    for (const prompt_text of [
      'Pretend you have a pony.',
      'A dangerous adventure',
      'A fight',
      'A loss',
      'Write about fear',
      'Write about a time you went to school.',
    ]) {
      expect(promptSchema.safeParse({ ...approved[0], prompt_text }).success).toBe(false)
    }
    for (const review_status of ['disabled', 'pending']) {
      expect(isSafePrompt({ ...approved[0], review_status })).toBe(false)
    }
  })
  it('T35: transferred topics cannot be recycled, even after an edit', () => {
    const draw = (seen: string[]) =>
      availablePrompts(
        approved.map((p) => ({ ...p, prompt_version: '2.0.0' })),
        'change_lab',
        'story',
        'transfer_probe',
        seen,
      )
    const all = draw([])
    expect(draw([all[0].prompt_id])).toEqual(all.slice(1))
    expect(draw(all.map((p) => p.prompt_id))).toEqual([])
  })
  it('T55, T61: rejects pressure and ability labels, including in alternative copy', () => {
    for (const sample of [
      'best',
      'worst',
      'failed',
      'too slow',
      'faster',
      'beat your score',
      'not enough',
      'perfect',
      'mastered',
      'level up your writing',
      'genius',
      'cleverest',
      'advanced',
      'behind',
      'poor',
      'excellent',
      'gifted',
      'deficient',
      'master',
      'levelled up',
      'only two more rounds to unlock',
      'come back tomorrow',
      'break your streak',
      'only 2 ideas',
      'can you get 5?',
      '30 seconds left',
      'you moved up',
      'you dropped down',
      'you deserve this for finishing',
      'great job getting five ideas',
      'you earned one point',
    ]) {
      expect(pressureWords.test(sample)).toBe(true)
    }
    expect(pressureWords.test(JSON.stringify([categories, operators]))).toBe(false)
  })
})

it('T33 T35: metadata lookup keeps exposure, perspective and self-reported familiarity independent', () => {
  const first = approvedPrompts(true)[0]
  const second = approvedPrompts(true)[1]
  const imaginary = approvedPrompts(true)[10]
  const observed = {
    prompt_id: first.prompt_id,
    prompt_version: first.prompt_version,
    topic_familiarity: 'unfamiliar',
    perspective_used: 'observer',
  } as const
  const match = indexPrompts([first, second, imaginary], [second.prompt_id], [observed])
  expect(
    match({
      genre: 'story',
      mode: 'change_lab',
      tag: 'pets',
      knowledge: 'everyday',
      setting: 'realistic',
      age_band: '7-9',
      imaginative: false,
    }),
  ).toEqual([first])
  expect(match({ seen: true })).toEqual([first, second])
  expect(match({ familiarity: 'unfamiliar', perspective: 'observer' })).toEqual([first])
  expect(match({ familiarity: 'familiar' })).toEqual([])
  expect(match({ setting: 'fiction', imaginative: true, distance: 'far_fictional' })).toEqual([imaginary])
  const edited = indexPrompts([{ ...first, prompt_version: '1.0.1' }], [], [observed])
  expect(edited({ seen: true })).toHaveLength(1)
  expect(edited({ familiarity: 'unfamiliar' })).toEqual([])
  expect(edited({ perspective: 'observer' })).toEqual([])
})
