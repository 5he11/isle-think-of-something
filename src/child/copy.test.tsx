// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initialAdventure } from '../adventure'
import { App } from '../App'
import { Decoration, Harbour } from '../Harbour'
import { needsCopyReview } from '../content/copyRules'
import { approvedPrompts } from '../content/prompts'
import { defaultSettings, newRound, type Game, type Round } from '../domain/types'
import { ChildGame } from './ChildGame'
import { currentClue, setCue } from './gameplay'

const game: Game = {
  settings: { ...defaultSettings, paper_enabled: true, reward_system_enabled: false },
  profile_id: crypto.randomUUID(),
  adventure: null,
  support: {},
  seen: [],
  resume: null,
  prompts: [approvedPrompts(true)[0]],
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

// Synthetic, neutral data only. Review whole controls as well as individual
// text nodes so adjacent elements cannot disguise a phrase.
function reviewScreen() {
  const statements: string[] = []
  for (const element of document.body.querySelectorAll('*')) {
    for (const name of ['aria-label', 'aria-description', 'title', 'alt', 'placeholder'])
      statements.push(element.getAttribute(name) ?? '')
    if (element.matches('button, p, summary, h1, h2, label, [role="status"]'))
      statements.push(element.textContent ?? '')
    for (const child of element.childNodes)
      if (child.nodeType === Node.TEXT_NODE) statements.push(child.textContent ?? '')
  }
  expect(statements.filter(needsCopyReview)).toEqual([])
}

beforeEach(() => {
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('#37 restored clues with missing or outdated wording use the reviewed question', () => {
  const round = newRound(game, game.prompts[0], 'idea_basket')
  setCue(round, 0, 3, true)
  const clue = round.cue_history[0]
  const reviewed = clue.text
  for (const text of [undefined, 'Choose your best person.', 'Your support level 3']) {
    clue.text = text
    expect(currentClue(round)).toBe(reviewed)
    expect(clue.text).toBe(text)
  }
})

it('#37 a confirmed checkpoint never claims an unsubmitted draft is saved', () => {
  const saves: Round[] = []
  render(
    <ChildGame
      game={game}
      onSave={(round) => saves.push(round)}
      onStop={vi.fn()}
      onHome={vi.fn()}
      onFinish={vi.fn()}
      status="Your ideas are saved."
    />,
  )
  click(/^Story Portal/)
  click('Draw a topic')
  click('Some')
  type(/What do you know/, '  best  color ')
  type(/What could we call/, 'Genius')
  expect(screen.getByText('These words are still in the box.')).toBeTruthy()
  click('Help')
  expect(JSON.stringify(saves)).not.toContain('Genius')
  click('Use this character')
  expect(screen.getByText('Your ideas are saved.')).toBeTruthy()
  expect(saves.at(-1)?.bridge).toMatchObject({ name: 'Genius', known: '  best  color ' })
  // Deliberately outside the copy scan. Child spelling and spacing stay intact.
  const words = '  the BEST  harbor '
  const count = saves.length
  type('Idea', words)
  expect(saves).toHaveLength(count)
  expect(screen.queryByText('Your ideas are saved.')).toBeNull()
  click('Need a clue')
  click('Pause')
  expect(screen.getByText('These words are still in the box.')).toBeTruthy()
  expect(JSON.stringify(saves)).not.toContain(words)
  click('Resume')
  click('Add idea')
  expect(saves.at(-1)?.raw_ideas[0].text).toBe(words)
  expect(screen.getByText('Your ideas are saved.')).toBeTruthy()
  click("I'm done for now")
  click('Keep them all')
  type(/What could happen next/, '  fastest boat  ')
  expect(screen.getByText('These words are still in the box.')).toBeTruthy()
  click('Stop')
  expect(JSON.stringify(saves)).not.toContain('fastest boat')
})

it('#37 first Help, Skip, empty selection, quiet writing and finish with rewards off', async () => {
  vi.stubGlobal('fetch', async (path: string, opts: RequestInit) => {
    if (path === '/api/game') return Response.json(game)
    const { round } = JSON.parse(String(opts.body))
    return Response.json({ revision: round.revision + 1, adventure: null, offer: null })
  })
  const { container } = render(<App />)
  await screen.findByText('Start a visit')
  reviewScreen()
  expect(container.textContent).not.toMatch(/Explorer Book|flag|badge|Decorate/)
  click('Start a visit')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  click('Help')
  expect(screen.getByText('Explorers use clues when they want them.')).toBeTruthy()
  reviewScreen()
  click('Skip')
  expect(screen.getByText('A different topic')).toBeTruthy()
  reviewScreen()
  click('A different topic')
  click('Draw a topic')
  click('Lots')
  click('Help')
  expect(screen.getByText('Explorers use clues when they want them.')).toBeTruthy()
  reviewScreen()
  click('Next clue')
  expect(screen.queryByText('Explorers use clues when they want them.')).toBeNull()
  click("I'm done for now")
  click('Help')
  expect(screen.getByText('You can finish without choosing.')).toBeTruthy()
  reviewScreen()
  click('Finish without choosing')
  click('Yes, quiet time')
  click('Help')
  expect(screen.getByText('You can stop here.')).toBeTruthy()
  reviewScreen()
  click('Finish')
  await screen.findByText('Your ideas are saved.')
  expect(container.textContent).not.toMatch(/Explorer Book|flag|badge|Decorate/)
  reviewScreen()
  click('Back to the harbour')
  expect(screen.getByText('Start a visit')).toBeTruthy()
})

it('#37 connection loss before opening and at Stop makes no promise or invitation', async () => {
  let offline = true
  vi.stubGlobal('fetch', async (path: string) => {
    if (offline || path !== '/api/game') throw new Error('Network failed')
    return Response.json(game)
  })
  const { container } = render(<App />)
  await screen.findByText('Connection needed')
  reviewScreen()
  offline = false
  click('Retry')
  await screen.findByText('Start a visit')
  click('Start a visit')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  await screen.findByText('Not saved yet.')
  reviewScreen()
  click('Stop')
  expect(screen.getByText('Stopped.')).toBeTruthy()
  await screen.findByText('Not saved yet.')
  expect(container.textContent).not.toMatch(
    /are saved|are safe|start|play|another|badge|flag|almost|close to/i,
  )
  reviewScreen()
})

it('#37 optional dialogue, equipped choices, deferred choice and failed decoration', async () => {
  const adventure = initialAdventure(game.profile_id)
  adventure.offered_pools = ['flag_symbols_v1']
  adventure.cosmetic_equipped.harbour_flag = 'shell'
  const home = vi.fn()
  const island = render(
    <Harbour
      game={{ ...game, settings: defaultSettings, adventure }}
      gate={vi.fn()}
      start={vi.fn()}
      stop={vi.fn()}
      choose={vi.fn()}
    />,
  )
  expect(screen.queryByText(/Crab:/)).toBeNull()
  for (const panel of ['Meet Inkling', 'Explore', 'Explorer Book', 'Decorate']) {
    click(panel)
    reviewScreen()
    if (panel === 'Decorate') expect(screen.getByText('Flag symbol · Shell')).toBeTruthy()
    click('Close')
  }
  island.unmount()
  render(
    <Decoration
      pool="flag_symbols_v1"
      firstShow={false}
      stop={vi.fn()}
      apply={vi.fn().mockRejectedValue(new Error())}
      home={home}
    />,
  )
  expect(screen.queryByText(/is saved/)).toBeNull()
  expect(screen.getByText('Pick one you like.')).toBeTruthy()
  click('Shell')
  await screen.findByText('That change isn’t saved yet. You can choose later.')
  reviewScreen()
  click('Choose later')
  expect(home).toHaveBeenCalledWith('later')
  click('Skip')
  expect(home).toHaveBeenCalledWith('skip')
})
