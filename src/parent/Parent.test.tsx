// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialAdventure } from '../adventure'
import { defaultSettings, newRound, updateRound, type Family } from '../domain/types'
import { bank } from '../content/prompts'
import { Parent } from './Parent'

function setup() {
  vi.stubGlobal('scrollTo', vi.fn())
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
    settings: { ...defaultSettings, bank_reviewed: true },
    rounds: [],
    events: [],
    prompts: [],
    adventure: initialAdventure(profile_id),
  }
  const r = newRound({ ...family, seen: [], support: {}, resume: null }, bank[0], 'idea_basket')
  r.parent_observation = 'fixture@example.test'
  family.rounds.push(r)
  const requests = vi.fn(async (_url: string, _request: RequestInit) => Response.json({ ok: true }))
  vi.stubGlobal('fetch', requests)
  const clipboard = vi.fn(async (_text: string) => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } })
  const exit = vi.fn()
  const reload = vi.fn(async () => {})
  const view = render(<Parent family={family} reload={reload} exit={exit} />)
  const show = (rounds: Family['rounds']) =>
    view.rerender(<Parent family={{ ...family, rounds }} reload={reload} exit={exit} />)
  return { requests, clipboard, exit, reload, show, round: r }
}
const click = (text: string) => fireEvent.click(screen.getByText(text))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
})

it('#36 keyboard review follows the prompt, saved observation and original history entry', async () => {
  const user = userEvent.setup()
  const { round, show, reload } = setup()
  const other = { ...round, round_id: crypto.randomUUID(), prompt_text: 'Another topic' }
  show([other, round])
  const entry = () => screen.getByText(round.prompt_text).closest('button')!
  entry().focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: round.prompt_text }))
  reload.mockImplementationOnce(async () => show([other, { ...round, revision: round.revision + 1 }]))
  screen.getByRole('button', { name: 'Save observations' }).focus()
  await user.keyboard('{Enter}')
  const confirmation = await screen.findByText('Observations saved.')
  expect(document.activeElement).toBe(confirmation)
  screen.getByRole('button', { name: 'All rounds' }).focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(entry())
})

it('#36 deletion returns focus to the history heading when the button no longer exists', async () => {
  const user = userEvent.setup()
  const { round, show, reload } = setup()
  click(round.prompt_text)
  click('Delete this round')
  const confirm = screen.getByRole('button', { name: 'Confirm deletion' })
  expect(confirm.hasAttribute('disabled')).toBe(true)
  screen.getByLabelText(/Remove this round with/).focus()
  await user.keyboard(' ')
  expect(confirm.hasAttribute('disabled')).toBe(false)
  reload.mockImplementationOnce(async () => show([]))
  confirm.focus()
  await user.keyboard('{Enter}')
  await screen.findByText('No saved rounds in this selection.')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: /^Rounds/ }))
})

it('#36 grouping announces distinct counts and moves focus to the group or restored choice', async () => {
  const user = userEvent.setup()
  const { round, show } = setup()
  round.raw_ideas = ['Boat', 'boat', 'Ship', 'Star', 'Sun'].map((text, i) => ({
    idea_id: crypto.randomUUID(),
    created_order: i + 1,
    provenance: 'child',
    text,
  }))
  show([updateRound(round)])
  click(round.prompt_text)
  click('Review similar ideas')
  const group = () =>
    screen.getByRole('button', {
      name: 'Group selected ideas',
      description: /Select at least two distinct ideas/,
    })
  const choice = (n: number) => screen.getByRole('checkbox', { name: new RegExp('^Idea ' + n + ' ') })
  expect(screen.getByText(/5 child fragments · 4 exact distinct/)).toBeTruthy()
  choice(1).focus()
  await user.keyboard(' ')
  expect((choice(2) as HTMLInputElement).checked).toBe(true)
  expect(screen.getByText('1 distinct idea selected')).toBeTruthy()
  expect(group().hasAttribute('disabled')).toBe(true)
  choice(3).focus()
  await user.keyboard(' ')
  expect(group().hasAttribute('disabled')).toBe(false)
  group().focus()
  await user.keyboard('{Enter}')
  const first = screen.getByRole('button', { name: 'Ungroup and edit group 1', description: /Boat .*Ship/ })
  expect(document.activeElement).toBe(first)
  await user.tab()
  expect(document.activeElement).toBe(choice(4))
  await user.keyboard(' {Tab} {Tab}{Enter}')
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Ungroup and edit group 2', description: 'Star / Sun' }),
  )
  first.focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(choice(1))
  expect(screen.getByText('2 distinct ideas selected')).toBeTruthy()
})

it('T46 T47 review, cancel, copy and explicit submission remain separate parent actions', async () => {
  const { requests, clipboard } = setup()
  click(bank[0].prompt_text)
  click('Copy for ChatGPT')
  expect(screen.getByText(/Possible email address/)).toBeTruthy()
  expect(screen.getByText('Copy to clipboard').hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getAllByText('Cancel')[0])
  expect(clipboard).not.toHaveBeenCalled()
  expect(requests).not.toHaveBeenCalled()
  click('Copy with JSON')
  click('I have reviewed the warning and want to continue')
  click('Copy to clipboard')
  await screen.findByText('Copied to the clipboard.')
  expect(clipboard).toHaveBeenCalledOnce()
  expect(clipboard.mock.calls[0][0]).toContain('\nJSON\n')
  expect(requests.mock.calls[0][0]).toBe('/api/parent/export')
  expect(JSON.parse(String(requests.mock.calls[0][1].body)).submission).toEqual({
    method: 'clipboard',
    status: 'copied_by_parent',
    submitted_by_parent: false,
  })
  click('Sharing history')
  click('I submitted this to ChatGPT')
  await screen.findByText('Submission recorded.')
  expect(JSON.parse(String(requests.mock.calls[1][1].body)).submission.submitted_by_parent).toBe(true)
})
it('T47 blocked clipboard makes no history entry', async () => {
  const { requests, clipboard } = setup()
  clipboard.mockRejectedValueOnce(new Error('blocked'))
  click(bank[0].prompt_text)
  click('Copy for ChatGPT')
  click('I have reviewed the warning and want to continue')
  click('Copy to clipboard')
  await screen.findByText(/Clipboard access failed/)
  expect(requests).not.toHaveBeenCalled()
})
it('T62 Learning Process and Adventure Engagement are separate views', async () => {
  const { exit } = setup()
  click('Learning Process')
  expect(screen.queryByText(/Pressure reported/i)).toBeNull()
  expect(screen.getByText(/Ideas before a requested clue/i)).toBeTruthy()
  click('Adventure Engagement')
  expect(screen.queryByText(/Ideas before a requested clue/i)).toBeNull()
  expect(screen.getAllByText(/Pressure reported/i)).toHaveLength(2)
  click('Lock and exit')
  await waitFor(() => expect(exit).toHaveBeenCalledOnce())
})
