// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { initialAdventure } from '../adventure'
import { defaultSettings, newRound, type Family } from '../domain/types'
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
  render(<Parent family={family} reload={vi.fn()} exit={exit} />)
  return { requests, clipboard, exit }
}
const click = (text: string) => fireEvent.click(screen.getByText(text))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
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
