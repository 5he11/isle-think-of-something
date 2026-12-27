// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialAdventure } from '../adventure'
import { approvedPrompts } from '../content/prompts'
import { defaultSettings, newRound, type Game, type Round } from '../domain/types'
import { Harbour, Decoration } from '../Harbour'
import { ChildGame } from './ChildGame'
import { addIdea } from './gameplay'

const game: Game = {
  profile_id: crypto.randomUUID(),
  settings: { ...defaultSettings, paper_enabled: true },
  adventure: null,
  prompts: approvedPrompts(true).slice(0, 6),
  support: {},
  resume: null,
  seen: [],
}
function play(resume?: Round) {
  const onStop = vi.fn()
  render(
    <ChildGame
      game={game}
      resume={resume}
      onSave={vi.fn()}
      onHome={vi.fn()}
      onStop={onStop}
      onFinish={vi.fn()}
      status=""
    />,
  )
  return onStop
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const heading = () => screen.getByRole('heading', { level: 1 })

beforeEach(() => {
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('T50 paging, choosing a prompt and closing Help keep focus on the relevant text or control', async () => {
  const user = userEvent.setup()
  play()
  await user.click(button(/^Idea Basket/))
  await user.click(button(/^Story /))
  await user.click(button('Other topics'))
  expect(document.activeElement).toBe(screen.getAllByRole('button', { name: /Explore|Imagine/ })[0])
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(heading())
  expect(screen.getByRole('heading', { level: 1, description: /How much do you know/ })).toBe(heading())
  expect(screen.getByRole('img', { name: 'Story' })).toBeTruthy()
  await user.click(button('Help'))
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { level: 2, name: /Who is in the story\?/ }),
  )
  expect(button('Help').getAttribute('aria-expanded')).toBe('true')
  await user.tab()
  expect(document.activeElement).toBe(button('Close help'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(button('Help'))
  expect(button('Help').getAttribute('aria-expanded')).toBe('false')
})

it('T50 clue navigation returns to the unchanged draft and the exit bar follows a panned keyboard', async () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0 })
  vi.stubGlobal('visualViewport', viewport)
  const user = userEvent.setup()
  const round = newRound(game, game.prompts[0], 'idea_basket')
  round.stage = 'GENERATION'
  const stop = play(round)
  const draft = screen.getByRole('textbox', { name: 'Idea', description: 'One word is enough.' })
  await user.type(draft, 'a boat')
  const bar = screen.getByRole('navigation', { name: 'Round controls' })
  viewport.offsetTop = 120
  viewport.dispatchEvent(new Event('resize'))
  expect(bar.style.getPropertyValue('--viewport-top')).toBe('120px')
  viewport.offsetTop = 0
  viewport.dispatchEvent(new Event('scroll'))
  expect(bar.style.getPropertyValue('--viewport-top')).toBe('0px')
  await user.click(button('Help'))
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { level: 2, name: /Who is in the story\?/ }),
  )
  await user.tab()
  expect(document.activeElement).toBe(button('Next clue'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { level: 2, name: /What do they want to do\?/ }),
  )
  await user.tab()
  await user.tab()
  expect(document.activeElement).toBe(button('Back to ideas'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(draft)
  await user.click(button('Need a clue'))
  await user.click(button('Skip clue'))
  expect(document.activeElement).toBe(draft)
  expect((draft as HTMLTextAreaElement).value).toBe('a boat')
  await user.click(button('Stop'))
  expect(stop).toHaveBeenCalledOnce()
})

it('T50 new choices, optional stretch and quiet time have a predictable focus path to Stop', async () => {
  const user = userEvent.setup()
  const round = newRound(game, game.prompts[0], 'idea_basket')
  round.stage = 'SELECTION'
  for (const word of ['one', 'two', 'three', 'four']) addIdea(round, word, 'child_typing', 'child')
  const stop = play(round)
  await user.click(button('Show other ideas'))
  expect(document.activeElement).toBe(button('four Pick this'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(heading())
  await user.click(button('Finish without stretching'))
  await user.tab()
  expect(document.activeElement).toBe(button('Yes, quiet time'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Quiet time' }))
  await user.tab()
  expect(document.activeElement).toBe(button('Finish'))
  await user.tab()
  await user.tab()
  expect(document.activeElement).toBe(button('Stop'))
  await user.keyboard('{Enter}')
  expect(stop).toHaveBeenCalledOnce()
})

it('T50 harbour disclosures return focus to their opener and a deferred offer has a page heading', async () => {
  const user = userEvent.setup()
  const { unmount } = render(
    <Harbour
      game={{ ...game, adventure: initialAdventure(game.profile_id) }}
      start={vi.fn()}
      stop={vi.fn()}
      gate={vi.fn()}
      choose={vi.fn()}
    />,
  )
  const open = button('Explore')
  await user.click(open)
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Explore' }))
  await user.tab()
  expect(document.activeElement).toBe(button('Close'))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(open)
  await user.keyboard('{Enter}')
  await user.click(button('Close'))
  expect(document.activeElement).toBe(open)
  unmount()
  render(
    <Decoration pool="flag_symbols_v1" firstShow={false} stop={vi.fn()} apply={vi.fn()} home={vi.fn()} />,
  )
  expect(heading().textContent).toBe('Flag symbol')
})
