// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { initialAdventure } from '../adventure'
import { defaultSettings, newRound, updateRound, type Family } from '../domain/types'
import { bank } from '../content/prompts'
import { Reports } from './Reports'
import { Paper, Review } from './Review'
import { oneRound } from './exports'

function setup() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  const profile_id = crypto.randomUUID()
  const family: Family = {
    profile_id,
    settings: defaultSettings,
    rounds: [],
    events: [],
    prompts: [],
    adventure: initialAdventure(profile_id),
  }
  const game = { ...family, seen: [], support: {}, resume: null }
  const r = newRound(game, bank[0], 'idea_basket')
  r.local_date = '2000-01-01'
  r.stage = 'CHILD_COMPLETE'
  r.observation.assessed = true
  r.raw_ideas.push({
    idea_id: crypto.randomUUID(),
    text: 'bird@example.test',
    provenance: 'child',
    created_order: 1,
  })
  family.rounds = [updateRound(r)]
  const requests = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true }))
  vi.stubGlobal('fetch', requests)
  return { family, requests, reload: vi.fn() }
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('T49 T62 printing keeps raw ideas optional, warns before print and never marks submission', async () => {
  const { family, requests, reload } = setup()
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  try {
    const { container } = render(<Reports family={family} reload={reload} panel="Reports" open={vi.fn()} />)
    // A monochrome bar prints beside each observed rate. Missing outcomes have no misleading zero bar.
    const rate = screen.getAllByText('Ideas before a requested clue')[0]
    expect(rate.querySelector('.paper-bar rect:last-child')?.getAttribute('width')).toBe('100')
    expect(screen.getAllByText('No adult content suggestions')[0].querySelector('.paper-bar')).toBeNull()
    fireEvent.click(screen.getByText('Review for printing'))
    expect(container.querySelector('pre')?.textContent).toContain(oneRound)
    expect(container.textContent).not.toContain('bird@example.test')
    fireEvent.click(screen.getByText('Cancel'))
    expect(print).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(/Include original prompts/))
    fireEvent.click(screen.getByText('Review for printing'))
    expect(screen.getByText('Print').hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByLabelText(/reviewed the warning/))
    fireEvent.click(screen.getByText('Print'))
    await screen.findByText('Print dialogue closed.')
    expect(print).toHaveBeenCalledOnce()
    expect(requests).not.toHaveBeenCalled()
  } finally {
    print.mockRestore()
  }
})

it('C06 mixed report dates, empty samples, support filters and drill-down use the same rows as JSON', () => {
  const { family, reload } = setup()
  const baseline = family.rounds[0]
  const transfer = newRound(
    { ...family, seen: [], resume: null, support: {} },
    bank.find((p) => p.training_or_probe === 'transfer_probe')!,
    'idea_basket',
  )
  transfer.local_date = '2000-02-01'
  transfer.initial_cue_level = 0
  family.rounds.push(transfer)
  family.paper = [
    {
      date: '2000-02-04',
      prompt: 'Synthetic paper',
      notes: null,
      writing: {
        ...transfer.optional_offline_writing,
        attempted: true,
        child_used_game_plan: false,
        started_without_content_prompt: true,
      },
    },
  ]
  const open = vi.fn()
  const { container } = render(<Reports family={family} reload={reload} panel="Reports" open={open} />)
  const preview = () => {
    fireEvent.click(screen.getByText('JSON'))
    return JSON.parse(container.querySelector('pre')!.textContent!)
  }
  const { periods } = preview()
  expect(periods[0].rounds).toEqual([baseline])
  expect(periods[1].rounds).toEqual([transfer])
  expect(periods[1].summary.fresh_paper_by_date).toEqual(family.paper)
  expect(periods[1].summary.learning.transfer_probe.excluded).toBe(1)
  fireEvent.change(screen.getByLabelText('Starting support'), { target: { value: '0' } })
  expect(screen.getByText('No saved rounds in this selection.')).toBeTruthy()
  fireEvent.click(within(container.querySelectorAll('.history')[1] as HTMLElement).getByRole('button'))
  expect(open).toHaveBeenCalledWith(transfer.round_id)
  const filtered = preview()
  expect(filtered.periods[0].rounds).toHaveLength(0)
  expect(filtered.periods[1].rounds).toEqual([transfer])
  expect(filtered.interpretation_caution).toContain(oneRound)
})

it('C06 prints the same comparison warning and known counts as the filtered download', () => {
  const { family, reload } = setup()
  const recent = structuredClone(family.rounds[0])
  recent.local_date = '2000-02-01'
  recent.round_id = crypto.randomUUID()
  recent.initial_cue_level = 0
  recent.assistance.adult_content_ideas_given = 0
  family.rounds.push(recent)
  const { container } = render(<Reports family={family} reload={reload} panel="Reports" open={vi.fn()} />)
  const preview = (label: string) => {
    fireEvent.click(screen.getByRole('button', { name: label }))
    return JSON.parse(container.querySelector('pre')!.textContent!)
  }
  const warning = screen.getByText(/No rounds match on starting support/).textContent
  const printed = preview('Review for printing')
  const download = preview('JSON')
  expect(printed.interpretation_caution).toContain(warning)
  expect(download.interpretation_caution).toBe(printed.interpretation_caution)
  const measures = printed.periods.map((p: { learning: unknown }) => p.learning)
  expect(measures).toEqual(
    download.periods.map((p: { summary: { learning: unknown } }) => p.summary.learning),
  )
  const key = recent.training_or_probe
  expect(measures[0][key].rates['No adult content suggestions']).toMatchObject({
    n: 0,
    missing: 1,
    percent: null,
  })
  expect(measures[1][key].rates['No adult content suggestions']).toMatchObject({ n: 1, yes: 1, missing: 0 })
  fireEvent.change(screen.getByLabelText('Starting support'), { target: { value: '0' } })
  expect(screen.queryByText(/No rounds match on starting support/)).toBeNull()
  expect(container.querySelector('pre')).toBeNull()
  expect(preview('JSON').interpretation_caution).toContain('both periods')
})

it('fresh paper saves explicit no-plan evidence separately from rounds, preserving unobserved values', async () => {
  const { family, reload, requests } = setup()
  render(<Paper family={family} reload={reload} />)
  for (const [label, value] of [
    ['Topic', 'Synthetic'],
    ['Date', '2000-01-01'],
    ['Writing attempted', 'true'],
    ['Started without a content suggestion', 'true'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByText('Save paper observation'))
  await screen.findByText('Saved.')
  expect(requests.mock.calls[0][0]).toBe('/api/parent/paper')
  expect(JSON.parse(String(requests.mock.calls[0][1].body))).toEqual({
    observation_id: expect.stringMatching(/^[\da-f-]{36}$/i),
    prompt: 'Synthetic',
    date: '2000-01-01',
    notes: null,
    writing: {
      attempted: true,
      started_without_content_prompt: true,
      adult_content_prompts_count: null,
      child_generated_plan_notes: null,
      child_used_game_plan: false,
    },
  })
  expect(reload).toHaveBeenCalledOnce()
})

it.each([
  ['CSV', 'csv_file'],
  ['JSON', 'json_file'],
  ['Markdown', 'markdown_file'],
])('T47 a reviewed %s file records its own method without claiming submission', async (label, method) => {
  const { family, requests, reload } = setup()
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:fixture', revokeObjectURL: vi.fn() })
  vi.useFakeTimers()
  try {
    render(<Reports family={family} reload={reload} panel="Reports" open={vi.fn()} />)
    fireEvent.click(screen.getByText(label))
    expect(requests).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(/reviewed the warning/))
    fireEvent.click(screen.getByText('Download'))
    await vi.runAllTimersAsync()
    expect(download).toHaveBeenCalledOnce()
    const { submission, round_ids } = JSON.parse(String(requests.mock.calls[0][1].body))
    expect(submission).toEqual({ status: 'exported_file', method, submitted_by_parent: false })
    expect(round_ids).toEqual([family.rounds[0].round_id])
  } finally {
    download.mockRestore()
    vi.useRealTimers()
  }
})

it('T38 T39 parent invalidation keeps the original research values out of learning measures', async () => {
  const { family, requests, reload } = setup()
  const round = family.rounds[0]
  round.timing.enabled = true
  round.timing.first_idea_latency_ms = 14000
  round.timing.first_idea_latency_valid = true
  round.selection.choice_latency_ms = 4200
  round.selection.choice_latency_valid = true
  round.selection.timing_recorded = true
  render(
    <Review family={family} reload={reload} round={round} saved={false} back={vi.fn()} onSaved={vi.fn()} />,
  )
  fireEvent.click(screen.getByText('Research timing'))
  fireEvent.click(screen.getByText('Invalidate recorded times'))
  fireEvent.change(screen.getByLabelText('Timing notes'), { target: { value: 'Synthetic interruption' } })
  fireEvent.click(screen.getByText('Save observations'))
  await screen.findByText('Saved.')
  const saved = JSON.parse(String(requests.mock.calls[0][1].body)).round
  expect(saved.timing).toMatchObject({
    first_idea_latency_ms: 14000,
    first_idea_latency_valid: false,
    notes: 'Synthetic interruption',
  })
  expect(saved.selection).toMatchObject({ choice_latency_ms: 4200, choice_latency_valid: false })
  expect(saved.reward_context).toEqual(round.reward_context)
  const { learning } = await import('./assessment')
  expect(learning([saved])).toEqual(learning([round]))
})
