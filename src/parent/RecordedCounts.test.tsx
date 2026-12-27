// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initialAdventure } from '../adventure'
import { bank } from '../content/prompts'
import { defaultSettings, newRound, updateRound, type Family, type Idea, type Round } from '../domain/types'
import { Review } from './Review'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function review(...sources: Idea['provenance'][]) {
  const profile_id = crypto.randomUUID()
  const family: Family = {
    profile_id,
    settings: defaultSettings,
    adventure: initialAdventure(profile_id),
    prompts: [],
    events: [],
    rounds: [],
  }
  const topic = bank.find((p) => p.training_or_probe === 'transfer_probe' && p.genre === 'story')!
  const draft = newRound({ ...family, support: {}, resume: null, seen: [] }, topic, 'idea_basket')
  draft.raw_ideas = sources.map((provenance, i) => ({
    idea_id: crypto.randomUUID(),
    created_order: i + 1,
    text: 'Fragment ' + i,
    provenance,
  }))
  const round = updateRound(draft)
  family.rounds.push(round)
  const writes: Round[] = []
  vi.stubGlobal('fetch', async (_url: string, request: RequestInit) => {
    writes.push(JSON.parse(String(request.body)).round)
    return Response.json({ ok: true })
  })
  const reload = vi.fn(async () => {})
  render(
    <Review family={family} round={round} saved={false} onSaved={vi.fn()} back={vi.fn()} reload={reload} />,
  )
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save observations' }))
  const submit = async () => {
    save()
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(writes).toHaveLength(1)
    return writes[0]
  }
  return { save, submit, writes }
}

const input = (field: HTMLElement, value: string) => fireEvent.input(field, { target: { value } })
const ideas = 'Adult content ideas given'
const reminders = 'Adult strategy reminders'
const attempted = 'Fresh topic attempted'

it('#36 T37 each adult count explains its own minimum and blocks blank or smaller totals', async () => {
  const { save, submit, writes } = review(
    'adult_content_help',
    'adult_strategy_prompt',
    'adult_content_help',
  )
  for (const [name, minimum] of [
    [ideas, 2],
    [reminders, 1],
  ] as const) {
    const field = screen.getByRole('spinbutton', {
      name,
      description: new RegExp('Minimum ' + minimum + ' .*recorded during play'),
    })
    expect(field.getAttribute('min')).toBe(String(minimum))
    expect(field.hasAttribute('required')).toBe(true)
    for (const value of ['', String(minimum - 1)]) {
      input(field, value)
      save()
      expect(document.activeElement).toBe(field)
      expect(screen.getByRole('alert').textContent).toContain('whole number of ' + minimum + ' or more')
      expect(writes).toEqual([])
    }
    input(field, String(minimum + 1))
    expect(field.getAttribute('aria-invalid')).toBe('false')
  }
  const attempt = screen.getByRole('combobox', { name: attempted })
  expect(attempt.hasAttribute('disabled')).toBe(false)
  fireEvent.change(attempt, { target: { value: 'false' } })
  const saved = await submit()
  expect(saved.assistance).toMatchObject({ adult_content_ideas_given: 3, adult_strategy_reminders: 2 })
  expect(saved.transfer_metrics?.attempted).toBe(false)
})

it('#36 T40 a child idea confirms the attempt while adult counts can stay unknown or zero', async () => {
  const { submit } = review('child')
  const attempt = screen.getByRole('combobox', { name: attempted, description: /recorded child idea/ })
  expect(attempt.hasAttribute('disabled')).toBe(true)
  expect(attempt.querySelector('option:checked')?.getAttribute('value')).toBe('true')
  input(screen.getByRole('spinbutton', { name: ideas }), '0')
  const other = screen.getByRole('spinbutton', { name: reminders })
  input(other, '1')
  input(other, '')
  const saved = await submit()
  expect(saved.transfer_metrics?.attempted).toBe(true)
  expect(saved.assistance).toMatchObject({ adult_content_ideas_given: 0, adult_strategy_reminders: null })
})
