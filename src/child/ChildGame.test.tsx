// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { approvedPrompts, pressureWords } from '../content/prompts'
import { categories, operators } from '../content/operators'
import { defaultSettings, newRound, roundSchema, type Round, type Game } from '../domain/types'
import { ChildGame } from './ChildGame'
import { addIdea, pickAny } from './gameplay'

const prompts = approvedPrompts(true)
const game: Game = {
  settings: defaultSettings,
  profile_id: crypto.randomUUID(),
  adventure: null,
  support: {},
  seen: [],
  resume: null,
  prompts,
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (value: string, label: string | RegExp = 'Idea') =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const done = "I'm done for now"

function setup(options: Partial<Game> = {}, resume?: Round) {
  const saves: Round[] = []
  const stop = vi.fn(),
    finish = vi.fn(),
    home = vi.fn()
  const { container, unmount } = render(
    <ChildGame
      game={{ ...game, ...options }}
      resume={resume}
      onStop={stop}
      onFinish={finish}
      onSave={(r) => saves.push(roundSchema.parse(r))}
      onHome={home}
      status="Saving…"
    />,
  )
  return { saves, last: () => saves[saves.length - 1], container, unmount, stop, finish, home }
}
function start(genre = 'Story', path = 'Idea Basket') {
  click(new RegExp('^' + path))
  if (path === 'Idea Basket') click(new RegExp('^' + genre + ' '))
  click('Draw a topic')
  click('Lots')
}
beforeEach(() => {
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('T01 T02 T18: collection stays separate and saves only confirmed actions', () => {
  const { last, saves, container } = setup()
  start()
  expect(last().stage).toBe('GENERATION')
  const checkpoints = saves.length
  type('  bird copy microwave noise  ')
  expect(saves.length).toBe(checkpoints)
  click('Need a clue')
  expect(last().raw_ideas).toHaveLength(0)
  expect(JSON.stringify(last())).not.toContain('microwave')
  click('Add idea')
  expect(last().raw_ideas[0].text).toBe('  bird copy microwave noise  ')
  expect(container.textContent).not.toMatch(
    /pick this|surprise me|keep them all|finish without choosing|rank|favourite|reward|flag|unlock|milestone|visits remaining|cosmetic/i,
  )
  click(done)
  expect(last().stage).toBe('SELECTION')
  expect(screen.getByText('Now you can pick any one.')).toBeTruthy()
})
it('T03 T30 T36 T37: verbatim mixed provenance, skips adult and unconfirmed fragments', () => {
  const { last, finish } = setup()
  start()
  type('content', 'Who is typing?')
  type('sun')
  click('Record grown-up help')
  type('reminder', 'Who is typing?')
  type('check')
  click('Record grown-up help')
  type('scribe', 'Who is typing?')
  type('bird copy microwave noise')
  click('Confirm exact words')
  type('typing', 'Who is typing?')
  type('and  wings? ')
  click('Add another idea')
  expect(last().input_mode).toBe('mixed')
  expect(last().raw_idea_count).toBe(2)
  expect(last().assistance).toMatchObject({ adult_content_ideas_given: 1, adult_strategy_reminders: 1 })
  expect(last().raw_ideas[2]).toMatchObject({
    text: 'bird copy microwave noise',
    provenance: 'child',
    input_mode: 'parent_scribe_verbatim',
  })
  const r = last()
  for (const p of ['speech_recognition_raw', 'game_scaffold', 'parent_transcription_correction'] as const)
    addIdea(r, 'not confirmed', 'on_device_speech', p)
  for (let i = 0; i < 30; i++) expect(pickAny(r.raw_ideas).provenance).toBe('child')
  expect(pickAny(r.raw_ideas.filter((e) => e.provenance !== 'child'))).toBeUndefined()
  click(done)
  expect(screen.queryByText('sun')).toBeNull()
  click('Surprise me')
  expect(last().selection.method).toBe('surprise_me_random_child_idea')
  expect([r.raw_ideas[2].idea_id, r.raw_ideas[3].idea_id]).toContain(last().selection.selected_idea_ids[0])
  click('Finish without stretching')
  expect(finish).toHaveBeenCalledTimes(1)
})
it('T52: pages through at most three, can change or keep all, optional stretch and paper', () => {
  const { last, finish } = setup({ settings: { ...defaultSettings, paper_enabled: true } })
  start('Opinion')
  expect(screen.getByRole('img', { name: 'Opinion' })).toBeTruthy()
  for (const text of ['apple', 'sky', 'hello', 'flower']) {
    type(text)
    click(/^Add( another)? idea$/)
  }
  click(done)
  expect(screen.getAllByRole('button', { name: /Pick this/ })).toHaveLength(3)
  click('Show other ideas')
  expect(screen.getAllByRole('button', { name: /Pick this/ })).toHaveLength(1)
  click(/flower Pick this/)
  expect(last().selection.selected_idea_ids).toEqual([last().raw_ideas[3].idea_id])
  click('Change my choice')
  click('Keep them all')
  expect(last().selection.selected_idea_ids).toHaveLength(4)
  type('lunch', /What example/)
  click('Add and finish')
  expect(last().stretch).toBe('lunch')
  click('Yes, quiet time')
  expect(last().optional_offline_writing.attempted).toBeNull()
  expect(screen.getByText('lunch')).toBeTruthy()
  click('Finish')
  expect(finish).toHaveBeenCalledTimes(1)
})
it('T04 T06 T08 T54: skip without penalty, no timer, rechoose intentionally, pause and stop in a cue', () => {
  const { last, saves, container, stop } = setup()
  click(/Idea Basket/)
  click(/^Story /)
  click(/pets/)
  const first = last().round_id
  // Spoken scenario for the scribe: “I don't want this one.” Honour the choice
  // using Skip. No transcript, extra idea or microphone is required.
  click('Skip')
  expect(last().raw_ideas).toEqual([])
  expect(last().skips.prompt_skipped).toBe(true)
  expect(last().actions).toEqual(['skip'])
  expect(container.textContent).not.toMatch(/score|warning|timer|seconds/i)
  click('A different topic')
  click('Other topics')
  expect(saves.length).toBe(2)
  click('Draw a topic')
  expect(last().round_id).not.toBe(first)
  click('Skip question')
  click('Help')
  click('Pause')
  click('Stop')
  expect(stop).toHaveBeenCalledTimes(1)
  expect(last().stage).toBe('STOPPED')
  expect(last().actions).toEqual(['clue_requested', 'stop'])
  expect(last().timing.round_finished_at).toBeNull()
})
it('T31: measured change uses only the ordered operator questions', () => {
  const { last, container } = setup()
  click('Just questions')
  start('Story', 'Change Lab')
  click('Skip character')
  for (const [i, op] of operators.story.steps.entries()) {
    click(i === 0 ? 'Need a clue' : 'Next clue')
    expect(container.textContent).toContain(op.question)
    expect(last().cue_history.at(-1)).toMatchObject({ operator: op.name, requested_by_child: true })
    for (const category of categories) expect(container.textContent).not.toContain(category)
  }
  click('Skip clue')
  expect(last().skips.cue_skips).toEqual(1)
  expect(last().raw_ideas).toEqual([])
  expect(last().game_supplied_content).toEqual([])
  click(done)
  click('Finish without choosing')
  expect(last().selection.method).toBe('none')
})
it('T32: observer uses only their own words; category taps and framing stay separate', () => {
  const { last, container } = setup()
  start('Story', 'Change Lab')
  type('my  pet', /What do you know/)
  type('Sam', /What could we call/)
  click('An observer')
  click('Use this character')
  expect(container.textContent).toContain('Think about “my  pet”. What might Sam notice?')
  expect(last().perspective_used).toBe('observer')
  expect(last().bridge).toMatchObject({ provenance: 'child', known: 'my  pet', name: 'Sam' })
  expect(last().game_supplied_content[0].counts_as_child_idea).toBe(false)
  click('Next clue')
  click('Next clue')
  click('Kinds of change')
  click('A visitor arrives')
  expect(last().strategy_taps).toEqual(['A visitor arrives'])
  expect(last().raw_ideas).toEqual([])
  type('bus')
  click('Add idea')
  click(done)
  click('Finish without choosing')
  expect(last().stage).toBe('CHILD_COMPLETE')
})
it('T50: keyboard enters a description, help and early exit without a pointer', async () => {
  const user = userEvent.setup()
  const { last, stop } = setup()
  const press = async (name: RegExp) => {
    const target = screen.getByRole('button', { name })
    for (let i = 0; i < 40 && document.activeElement !== target; i++) await user.tab()
    expect(document.activeElement).toBe(target)
    await user.keyboard('{Enter}')
  }
  await press(/^Idea Basket/)
  await press(/^Description/)
  await press(/^Draw a topic/)
  expect(screen.getByRole('img', { name: 'Description' })).toBeTruthy()
  await press(/^Some$/)
  await press(/^I need information first/)
  expect(last().actions).toEqual(['information_needed'])
  await press(/^Stop$/)
  expect(stop).toHaveBeenCalledOnce()
})
it('T55 T61: child copy, labels and fallbacks do not press for rewards or grade the player', () => {
  const { container } = setup()
  const scan = () => {
    const labels = Array.from(container.querySelectorAll('[aria-label]')).map((e) =>
      e.getAttribute('aria-label'),
    )
    expect(pressureWords.test([container.textContent, ...labels].join(' '))).toBe(false)
  }
  scan()
  click(/Story Portal/)
  scan()
  click('Draw a topic')
  scan()
  click('Some')
  scan()
  click('Skip character')
  scan()
  click('Help')
  scan()
  click(done)
  scan()
})
it('T38: explicit timing subtracts pauses and leaves choice missing if never made', () => {
  vi.useFakeTimers()
  const r = newRound(
    { ...game, settings: { ...defaultSettings, timing_enabled: true } },
    prompts[0],
    'idea_basket',
  )
  const { last } = setup({ settings: { ...defaultSettings, timing_enabled: true } }, r)
  click('Lots')
  vi.advanceTimersByTime(2500)
  click('Pause')
  vi.advanceTimersByTime(20_000)
  click('Resume')
  type('boat')
  click('Add idea')
  expect(last().timing.first_idea_latency_ms).toBe(2500)
  click(done)
  vi.advanceTimersByTime(500)
  click('Finish without choosing')
  expect(last().selection.choice_latency_ms).toBeNull()
})

it('T31 T35: New Adventure excludes every seen topic and starts one step down; help still works', () => {
  const reserved = prompts.filter((p) => p.genre === 'story' && p.training_or_probe === 'transfer_probe')
  const { last, unmount } = setup({
    settings: { ...defaultSettings, transfer_enabled: true, transfer_lower: true },
    seen: reserved.slice(1).map((p) => p.prompt_id),
  })
  click('New Adventure')
  start()
  expect(last().initial_cue_level).toBe(2)
  expect(last().prompt_id).toBe(reserved[0].prompt_id)
  expect(last().transfer_metrics?.attempted).toBeNull()
  expect(last().transfer_metrics?.completed_without_adult_content_help).toBeNull()
  expect(last().cue_history[0].text).toBe('PERSON')
  click('Need a clue')
  expect(last().highest_support_used).toBe(3)
  click('Skip')
  click('A different topic')
  expect(screen.queryByText('Draw a topic')).toBeNull()
  click('Change path')
  start()
  expect(last().training_or_probe).toBe('training')
  unmount()
})
it.each([0, 1, 2, 3] as const)(
  'initial support %i still allows explicit help, with no leaked numeric labels',
  (level) => {
    const { last, container } = setup({ support: { 'story:idea_basket': level } })
    start()
    expect(last().cue_history[0]?.cue_level ?? 0).toBe(level)
    expect(last().assistance.child_requested_hint_count).toBe(0)
    expect(container.textContent).not.toMatch(/level \d|master|advanced/i)
    click('Help')
    expect(last().cue_history.at(-1)?.cue_level).toBe(3)
    expect(last().assistance.child_requested_hint_count).toBe(1)
  },
)

function localEngine(available = 'available') {
  const start = vi.fn()
  const abort = vi.fn()
  class Engine {
    static available = vi.fn(async () => available)
    static install = vi.fn()
    lang = ''
    get processLocally() {
      return this.local
    }
    set processLocally(enabled: boolean) {
      this.local = enabled
    }
    private local = false
    start = start
    abort = abort
    onresult: ((event: unknown) => void) | null = null
    onerror: ((event: { error: string }) => void) | null = null
    onend: (() => void) | null = null
    onnomatch: (() => void) | null = null
    constructor() {
      sessions.push(this)
    }
  }
  const sessions: Engine[] = []
  vi.stubGlobal('SpeechRecognition', Engine)
  return { Engine, sessions, start, abort }
}
afterEach(() => vi.unstubAllGlobals())
it('no speech route on unsupported platforms', () => {
  setup()
  start()
  expect(screen.queryByText('Speak on this device')).toBeNull()
})
it('keyboard focus stays on Speak through cancellation and retry, then follows the draft', async () => {
  const engine = localEngine()
  const user = userEvent.setup()
  setup()
  start()
  const button = screen.getByRole('button', { name: 'Speak on this device' })
  const field = screen.getByLabelText('Idea')
  button.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Cancel listening' })).toBe(button)
  expect(document.activeElement).toBe(button)
  await user.keyboard('{Enter}')
  expect(engine.abort).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Speak on this device' })).toBe(button)
  expect(document.activeElement).toBe(button)
  await user.keyboard('{Enter}')
  act(() => engine.sessions[1].onend?.())
  expect(screen.getByText(/didn’t catch that/)).toBeTruthy()
  expect(document.activeElement).toBe(button)
  await user.keyboard('{Enter}')
  act(() => engine.sessions[2].onresult?.({ results: [{ isFinal: true, 0: { transcript: 'boat' } }] }))
  expect(document.activeElement).toBe(field)
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear these words' }))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(field)
  expect((field as HTMLTextAreaElement).value).toBe('')
})
it.each(['Stop', 'Help'])(
  'a speech outcome leaves focus on %s when the child has moved on',
  async (name) => {
    const engine = localEngine()
    setup()
    start()
    await userEvent.click(screen.getByText('Speak on this device'))
    const target = screen.getByRole('button', { name })
    target.focus()
    act(() => {
      if (name === 'Stop')
        engine.sessions[0].onresult?.({ results: [{ isFinal: true, 0: { transcript: 'boat' } }] })
      else engine.sessions[0].onerror?.({ error: 'not-allowed' })
    })
    expect(screen.queryByText('Cancel listening')).toBeNull()
    expect(document.activeElement).toBe(target)
  },
)
it.each(['downloadable', 'downloading', 'unavailable'])(
  'no speech session or download when local language is %s',
  async (status) => {
    const engine = localEngine(status)
    setup()
    start()
    click('Speak on this device')
    await screen.findByText(/Try typing/)
    expect(engine.Engine.available).toHaveBeenCalledWith({ langs: ['en-GB'], processLocally: true })
    expect(engine.Engine.install).not.toHaveBeenCalled()
    expect(engine.start).not.toHaveBeenCalled()
  },
)
it.each(['not-allowed', 'service-not-allowed', 'audio-capture', 'network'])(
  'speech error %s leaves both typing and Parent Scribe available',
  async (error) => {
    const engine = localEngine()
    const { last } = setup()
    start()
    await userEvent.click(screen.getByText('Speak on this device'))
    const session = engine.sessions[0]
    const end = session.onend
    act(() => {
      session.onerror?.({ error })
      end?.()
    })
    expect(screen.getByText(/Try typing/)).toBeTruthy()
    expect(screen.queryByText('Speak on this device')).toBeNull()
    expect(document.activeElement).toBe(screen.getByLabelText('Idea'))
    expect(last().raw_ideas).toEqual([])
    type('boats')
    click('Add idea')
    type('scribe', 'Who is typing?')
    type('boats with sails')
    click('Confirm exact words')
    expect(last().raw_ideas).toMatchObject([
      { text: 'boats', provenance: 'child', input_mode: 'child_typing' },
      { text: 'boats with sails', provenance: 'child', input_mode: 'parent_scribe_verbatim' },
    ])
    expect(engine.start).toHaveBeenCalledOnce()
    expect(engine.abort).toHaveBeenCalledOnce()
  },
)
it.each(['availability', 'start'])('a rejected speech %s check falls back safely', async (failure) => {
  const engine = localEngine()
  const blocked = new DOMException('Blocked', 'NotAllowedError')
  if (failure === 'availability') engine.Engine.available.mockRejectedValueOnce(blocked)
  else
    engine.start.mockImplementationOnce(() => {
      throw blocked
    })
  const { last } = setup()
  start()
  click('Speak on this device')
  await screen.findByText(/Try typing/)
  expect(engine.start).toHaveBeenCalledTimes(failure === 'start' ? 1 : 0)
  expect(engine.abort).toHaveBeenCalledOnce()
  expect(engine.Engine.install).not.toHaveBeenCalled()
  expect(last().raw_ideas).toEqual([])
  expect((screen.getByLabelText('Idea') as HTMLTextAreaElement).readOnly).toBe(false)
})
it.each(['blank', 'no-speech', 'no-match', 'interim only', 'no result'])(
  'missed speech (%s) allows an explicit retry without storing a fragment',
  async (outcome) => {
    const engine = localEngine()
    const { last } = setup()
    start()
    const speak = () => userEvent.click(screen.getByText('Speak on this device'))
    await speak()
    const session = engine.sessions[0]
    const end = session.onend
    act(() => {
      if (outcome === 'blank') session.onresult?.({ results: [{ isFinal: true, 0: { transcript: '  ' } }] })
      if (outcome === 'no-speech') session.onerror?.({ error: 'no-speech' })
      if (outcome === 'no-match') session.onnomatch?.()
      if (outcome === 'interim only')
        session.onresult?.({ results: [{ isFinal: false, 0: { transcript: 'unfinished' } }] })
      end?.()
    })
    expect(screen.getByText(/didn’t catch that/)).toBeTruthy()
    expect(screen.queryByText('Confirm spoken words')).toBeNull()
    expect(last().raw_ideas).toEqual([])
    expect(engine.start).toHaveBeenCalledOnce()
    await speak()
    expect(engine.Engine.available).toHaveBeenCalledTimes(2)
    expect(engine.sessions[1].processLocally).toBe(true)
    act(() => {
      end?.()
      engine.sessions[1].onresult?.({ results: [{ isFinal: true, 0: { transcript: 'boat' } }] })
    })
    expect(screen.queryByText(/didn’t catch that/)).toBeNull()
    expect(last().raw_ideas).toEqual([])
    click('Confirm spoken words')
    expect(last().raw_idea_count).toBe(1)
    expect(last().raw_ideas.map((idea) => idea.text)).toEqual(['boat', 'boat'])
  },
)
it('typing after missed speech clears the message and saves only the typed idea', async () => {
  const engine = localEngine()
  const { last } = setup()
  start()
  await userEvent.click(screen.getByText('Speak on this device'))
  act(() => engine.sessions[0].onend?.())
  expect(screen.getByText(/didn’t catch that/)).toBeTruthy()
  type('still  water')
  expect(screen.queryByText(/didn’t catch that/)).toBeNull()
  click('Add idea')
  expect(last().raw_ideas).toMatchObject([
    { text: 'still  water', provenance: 'child', input_mode: 'child_typing' },
  ])
  expect(engine.start).toHaveBeenCalledOnce()
})
it('no keystroke or transcript sent before confirmation, keeps raw and corrected speech distinct', async () => {
  const engine = localEngine()
  const { last } = setup()
  start()
  expect(engine.Engine.available).not.toHaveBeenCalled()
  await userEvent.click(screen.getByText('Speak on this device'))
  const session = engine.sessions[0]
  expect(session.processLocally).toBe(true)
  expect(session.lang).toBe('en-GB')
  expect(engine.start).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByText('Help'))
  session.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'love bead' } }] })
  await screen.findByText('Confirm spoken words')
  expect(last().raw_ideas).toEqual([])
  type('lovebird')
  const attribution = screen.getByRole('checkbox', { name: 'A parent corrected these words' })
  expect((attribution as HTMLInputElement).checked).toBe(false)
  fireEvent.click(attribution)
  expect(last().raw_ideas).toEqual([])
  click('Confirm spoken words')
  expect(last().raw_ideas).toMatchObject([
    { provenance: 'speech_recognition_raw', text: 'love bead' },
    { provenance: 'parent_transcription_correction', text: 'lovebird' },
    { provenance: 'child', text: 'lovebird' },
  ])
  expect(last().input_mode).toBe('on_device_speech')
  expect(last().raw_idea_count).toBe(1)
  click(done)
  click('Surprise me')
  expect(last().selection.selected_idea_ids).toEqual([last().raw_ideas[2].idea_id])
})
it('speech confirmed as heard keeps both copies and mixes with subsequent typing', async () => {
  const engine = localEngine()
  const { last } = setup()
  start()
  await userEvent.click(screen.getByText('Speak on this device'))
  const transcript = ' blue  shells '
  engine.sessions[0].onresult?.({ results: [{ isFinal: true, 0: { transcript } }] })
  await screen.findByText('Confirm spoken words')
  expect(screen.queryByRole('checkbox', { name: 'A parent corrected these words' })).toBeNull()
  click('Confirm spoken words')
  expect(last().raw_ideas).toMatchObject([
    { provenance: 'speech_recognition_raw', text: transcript, input_mode: 'on_device_speech' },
    { provenance: 'child', text: transcript, input_mode: 'on_device_speech' },
  ])
  expect(last().raw_idea_count).toBe(1)
  type('waves')
  click('Add another idea')
  expect(last().input_mode).toBe('mixed')
  expect(last().raw_idea_count).toBe(2)
  expect(last().raw_ideas[2]).toMatchObject({
    provenance: 'child',
    text: 'waves',
    input_mode: 'child_typing',
  })
})
it('speech edits belong to the child unless a parent correction is marked for that exact text', async () => {
  const engine = localEngine()
  const { last } = setup()
  start()
  const correction = () =>
    screen.getByRole('checkbox', { name: 'A parent corrected these words' }) as HTMLInputElement
  const speak = async (transcript: string) => {
    await userEvent.click(screen.getByText('Speak on this device'))
    engine.sessions.at(-1)!.onresult?.({ results: [{ isFinal: true, 0: { transcript } }] })
    await screen.findByText('Confirm spoken words')
  }
  await speak('sea')
  type('see')
  fireEvent.click(correction())
  click('Clear these words')
  await speak('see horse')
  type('seahorse')
  expect(correction().checked).toBe(false)
  fireEvent.click(correction())
  expect(correction().checked).toBe(true)
  type('  sea  horse ')
  expect(correction().checked).toBe(false)
  expect(last().raw_ideas).toEqual([])
  click('Confirm spoken words')
  expect(last().raw_ideas).toMatchObject([
    { provenance: 'speech_recognition_raw', text: 'see horse' },
    { provenance: 'child', text: '  sea  horse ' },
  ])
  expect(last().raw_idea_count).toBe(1)
  expect(last().input_mode).toBe('on_device_speech')
  click(done)
  click('Surprise me')
  expect(last().selection.selected_idea_ids).toEqual([last().raw_ideas[1].idea_id])
})
it('a quick tab switch cancels a pending speech check before React commits the pause', async () => {
  const engine = localEngine()
  let resolve!: (value: string) => void
  const check = new Promise<string>((done) => {
    resolve = done
  })
  engine.Engine.available.mockReturnValueOnce(check)
  const hidden = vi.spyOn(document, 'hidden', 'get')
  try {
    setup()
    start()
    click('Speak on this device')
    await act(async () => {
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      expect(engine.abort).toHaveBeenCalledOnce()
      hidden.mockReturnValue(false)
      resolve('available')
      await check
    })
    click('Resume')
    expect(engine.start).not.toHaveBeenCalled()
    expect(screen.getByText('Speak on this device')).toBeTruthy()
  } finally {
    hidden.mockRestore()
  }
})

it('Pause rejects late speech immediately and preserves an existing correction for review', async () => {
  const engine = localEngine()
  const { last } = setup()
  start()
  const speak = () => userEvent.click(screen.getByText('Speak on this device'))
  await speak()
  const late = engine.sessions[0].onresult
  act(() => {
    screen.getByRole('button', { name: 'Pause' }).click()
    expect(engine.abort).toHaveBeenCalledOnce()
    late?.({ results: [{ isFinal: true, 0: { transcript: 'ignored' } }] })
  })
  click('Resume')
  expect(screen.queryByText('Confirm spoken words')).toBeNull()
  await speak()
  act(() => engine.sessions[1].onresult?.({ results: [{ isFinal: true, 0: { transcript: 'pear' } }] }))
  type('  pair  ')
  const correction = () =>
    screen.getByRole('checkbox', { name: 'A parent corrected these words' }) as HTMLInputElement
  fireEvent.click(correction())
  click('Pause')
  click('Resume')
  expect(correction().checked).toBe(true)
  expect((screen.getByLabelText('Idea') as HTMLTextAreaElement).value).toBe('  pair  ')
  expect(last().raw_ideas).toEqual([])
  click('Confirm spoken words')
  expect(last().raw_ideas.map((i) => i.text)).toEqual(['pear', '  pair  ', '  pair  '])
  expect(last().raw_idea_count).toBe(1)
})

it('speech cancellation, Stop and denial do not retain audio or submit text', async () => {
  const engine = localEngine()
  const { last, unmount, stop } = setup()
  start()
  const speak = () => userEvent.click(screen.getByText('Speak on this device'))
  await speak()
  const late = engine.sessions[0].onresult
  click('Cancel listening')
  expect(engine.abort).toHaveBeenCalledOnce()
  await speak()
  act(() => late?.({ results: [{ isFinal: true, 0: { transcript: 'discarded' } }] }))
  expect(screen.getByText('Cancel listening')).toBeTruthy()
  expect(screen.queryByText('Confirm spoken words')).toBeNull()
  engine.sessions[1].onerror?.({ error: 'not-allowed' })
  await screen.findByText(/Try typing/)
  expect(last().raw_ideas).toEqual([])
  unmount()
  const next = setup()
  start()
  await speak()
  click('Stop')
  expect(stop).not.toHaveBeenCalled()
  expect(next.stop).toHaveBeenCalledOnce()
  expect(engine.abort).toHaveBeenCalledTimes(3)
  expect(next.last().raw_ideas).toEqual([])
})

it('T06, T54: paper is optional. Declining and stopping in quiet mode are both immediate', () => {
  const settings = { ...defaultSettings, paper_enabled: true }
  const first = setup({ settings })
  start()
  click(done)
  click('Finish without choosing')
  click('No, thanks')
  expect(first.last().paper_invited).toBe(false)
  expect(first.last().optional_offline_writing.attempted).toBeNull()
  expect(first.finish).toHaveBeenCalledOnce()
  first.unmount()
  const second = setup({ settings })
  start()
  click(done)
  click('Finish without choosing')
  click('Yes, quiet time')
  click('Stop')
  expect(second.stop).toHaveBeenCalledOnce()
  expect(second.finish).not.toHaveBeenCalled()
  expect(second.last().stage).toBe('STOPPED')
})

it('T06: reopens a saved clue, keeping existing IDs and local drafts across breaks', () => {
  const original = setup()
  start()
  type('bird')
  click('Add idea')
  click('Need a clue')
  const previous = original.last()
  original.unmount()
  const resumed = setup({}, previous)
  type('tree')
  click('Pause')
  click('Help')
  click('Resume')
  click('Add another idea')
  expect(resumed.last().round_id).toBe(previous.round_id)
  expect(resumed.last().raw_ideas[0]).toEqual(previous.raw_ideas[0])
  expect(resumed.last().raw_ideas[1].text).toBe('tree')
  click(done)
  click('Keep them all')
  type('up', /What could happen next/)
  click('Pause')
  click('Resume')
  click('Add and finish')
  expect(resumed.last().stretch).toBe('up')
})

it('T38: timing remains off through breaks, choices and a long idle period', () => {
  vi.useFakeTimers()
  const { last, saves } = setup()
  start()
  type('bird')
  click('Add idea')
  click('Pause')
  vi.advanceTimersByTime(3600_000)
  click('Resume')
  click(done)
  vi.advanceTimersByTime(3600_000)
  click('Surprise me')
  click('Finish without stretching')
  for (const r of saves) {
    expect(r.timing).toMatchObject({
      enabled: false,
      pause_intervals: [],
      round_started_at: null,
      round_finished_at: null,
      first_idea_latency_ms: null,
    })
    expect(r.selection).toMatchObject({
      choice_latency_ms: null,
      choice_latency_valid: null,
      timing_recorded: false,
    })
  }
  expect(last().stage).toBe('CHILD_COMPLETE')
})

it('T35: another device can take a topic before it opens, with Stop available during the check', async () => {
  const pool = prompts
    .filter((p) => p.genre === 'story' && p.training_or_probe === 'transfer_probe')
    .slice(0, 1)
  const stop = vi.fn()
  const reserveProbe = vi.fn(async () => null)
  const { unmount } = render(
    <ChildGame
      game={{ ...game, settings: { ...defaultSettings, transfer_enabled: true }, prompts: pool }}
      onSave={vi.fn()}
      onFinish={vi.fn()}
      status=""
      onHome={vi.fn()}
      onStop={stop}
      reserveProbe={reserveProbe}
    />,
  )
  click('New Adventure')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  expect(await screen.findByText(/already in use/)).toBeTruthy()
  expect(screen.queryByText(pool[0].prompt_text)).toBeNull()
  expect(screen.queryByText('Draw a topic')).toBeNull()
  unmount()
  render(
    <ChildGame
      game={{ ...game, settings: { ...defaultSettings, transfer_enabled: true }, prompts: pool }}
      onSave={vi.fn()}
      onFinish={vi.fn()}
      status=""
      onHome={vi.fn()}
      onStop={stop}
      reserveProbe={() => new Promise(() => {})}
    />,
  )
  click('New Adventure')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  click('Stop')
  expect(stop).toHaveBeenCalledOnce()
})

it('T06 Stop after a skipped prompt preserves both actions on the original round', () => {
  const { last, stop } = setup()
  start()
  const id = last().round_id
  click('Skip')
  click('Stop')
  expect(stop).toHaveBeenCalledOnce()
  expect(last()).toMatchObject({
    round_id: id,
    stage: 'STOPPED',
    actions: ['skip', 'stop'],
    skips: { prompt_skipped: true, round_stopped_early: true },
  })
})

it('T33: filtering a topic does not commit an exposure until the child opens it', () => {
  const { saves, last } = setup()
  click(/^Idea Basket/)
  click(/^Story /)
  type('pets', 'Show topics about')
  expect(saves).toHaveLength(0)
  click('Draw a topic')
  expect(prompts.find((t) => t.prompt_id === last().prompt_id)?.tags).toContain('pets')
  expect(last().prompt_seen_before).toBe(false)
})

it('T32: changing or skipping a character removes old framing, preserves words and records the previous idea count', () => {
  const { last, container } = setup()
  start('Story', 'Story Portal')
  type('Nia', /What could we call/)
  click('Use this character')
  expect(last().bridge?.child_ideas_before).toBe(0)
  type('green')
  click('Add idea')
  click('Change character')
  type('Rin', /What could we call/)
  click('An observer')
  click('Use this character')
  expect(last().bridge).toMatchObject({ name: 'Rin', route: 'observer', child_ideas_before: 1 })
  expect(last().perspective_used).toBe('observer')
  expect(container.textContent).not.toContain('Nia')
  click('Change character')
  click('Skip character')
  expect(last().perspective_used).toBe('not_applicable')
  expect(last().bridge).toBeNull()
  expect(container.textContent).not.toMatch(/Nia|Rin/)
  expect(last().game_supplied_content).toHaveLength(2)
  expect(last().raw_idea_count).toBe(1)
  click('Change character')
  expect((screen.getByLabelText(/What could we call/) as HTMLInputElement).value).toBe('')
  click('My own view')
  click('Use my own view')
  expect(last().perspective_used).toBe('first_person')
  expect(last().bridge?.child_ideas_before).toBe(1)
})

it('T31: one thinking question at a time in measured Change Lab, even with a character', () => {
  const { last, container } = setup()
  click('Just questions')
  start('Story', 'Change Lab')
  type('Rose', /What could we call/)
  click('Use this character')
  expect(container.textContent).toContain('What might Rose notice?')
  expect(last().cue_history).toHaveLength(0)
  for (const op of operators.story.steps) expect(container.textContent).not.toContain(op.question)
  click('Need a clue')
  expect(container.textContent).not.toContain('What might Rose notice?')
  expect(container.textContent).toContain(operators.story.steps[0].question)
  click('Next clue')
  expect(container.textContent).not.toContain(operators.story.steps[0].question)
  expect(container.textContent).toContain(operators.story.steps[1].question)
  click('Back to ideas')
  expect(container.textContent).toContain('What might Rose notice?')
  expect(container.textContent).not.toContain(operators.story.steps[1].question)
  type('windy')
  click('Add idea')
  expect(last().raw_ideas[0].operator_tag).toBeUndefined()
  expect(last().raw_ideas[0].text).toBe('windy')
})

it('T35: New Adventure honours explicit support set for this mode only, even with the override values hidden', () => {
  const key = 'story:idea_basket'
  const settings = { ...defaultSettings, transfer_enabled: true, transfer_lower: true }
  const support = { [key]: 2 } as const
  const first = setup({ settings, support, fixed_support: [key] })
  click('New Adventure')
  start()
  expect(first.last().initial_cue_level).toBe(2)
  first.unmount()
  const second = setup({ settings, support, fixed_support: ['story:change_lab'] })
  click('New Adventure')
  start()
  expect(second.last().initial_cue_level).toBe(1)
  second.unmount()
  const third = setup({ settings: { ...settings, overrides: { [key]: 3 } }, support })
  click('New Adventure')
  start()
  expect(third.last().initial_cue_level).toBe(3)
})

it.each(['Stop', 'Skip'])(
  'T35: %s during reservation releases the topic without registering exposure',
  async (action) => {
    const prompt = prompts.find((p) => p.genre === 'story' && p.training_or_probe === 'transfer_probe')!
    let resolve!: (revision: number) => void
    const pending = new Promise<number>((done) => {
      resolve = done
    })
    const reserve = vi.fn((_r: Round) => pending)
    const cancel = vi.fn()
    const save = vi.fn()
    const stop = vi.fn()
    render(
      <ChildGame
        game={{ ...game, settings: { ...defaultSettings, transfer_enabled: true }, prompts: [prompt] }}
        onSave={save}
        onStop={stop}
        onHome={vi.fn()}
        status=""
        onFinish={vi.fn()}
        reserveProbe={reserve}
        onCancelProbe={cancel}
      />,
    )
    click('New Adventure')
    click(/^Idea Basket/)
    click(/^Story /)
    click('Draw a topic')
    expect(screen.queryByText(prompt.prompt_text)).toBeNull()
    click(action)
    expect(cancel).toHaveBeenCalledExactlyOnceWith(reserve.mock.calls[0][0], action.toLowerCase())
    expect(stop).toHaveBeenCalledTimes(action === 'Stop' ? 1 : 0)
    resolve(0)
    await pending
    expect(save).not.toHaveBeenCalled()
    expect(screen.queryByText(prompt.prompt_text)).toBeNull()
  },
)

it('T35: a successful reservation enqueues exposure once with the reserved identity', async () => {
  const prompt = prompts.find((p) => p.genre === 'story' && p.training_or_probe === 'transfer_probe')!
  const reserve = vi.fn(async (_r: Round) => 0)
  const cancel = vi.fn()
  const save = vi.fn()
  render(
    <ChildGame
      game={{ ...game, settings: { ...defaultSettings, transfer_enabled: true }, prompts: [prompt] }}
      onSave={save}
      onStop={vi.fn()}
      onHome={vi.fn()}
      status=""
      onFinish={vi.fn()}
      reserveProbe={reserve}
      onCancelProbe={cancel}
    />,
  )
  click('New Adventure')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  expect(await screen.findByText(prompt.prompt_text)).toBeTruthy()
  expect(save).toHaveBeenCalledOnce()
  const round_id = reserve.mock.calls[0][0].round_id
  expect(save.mock.calls[0][0]).toMatchObject({
    round_id,
    revision: 0,
    actions: [],
    stage: 'FAMILIARITY_CHECK_OPTIONAL',
  })
  click('Stop')
  expect(cancel).not.toHaveBeenCalled()
  expect(save.mock.calls[1][0]).toMatchObject({ round_id, actions: ['stop'], stage: 'STOPPED' })
})

it('#43 First idea and choice clocks are separate. A pause does not count towards choosing.', () => {
  vi.useFakeTimers()
  const { last } = setup({ settings: { ...defaultSettings, timing_enabled: true } })
  start()
  vi.advanceTimersByTime(2400)
  type('green kite')
  click('Add idea')
  click(done)
  vi.advanceTimersByTime(400)
  click('Pause')
  vi.advanceTimersByTime(8000)
  click('Resume')
  vi.advanceTimersByTime(500)
  click('Surprise me')
  click('Finish without stretching')
  expect(last().timing.first_idea_latency_ms).toBe(2400)
  expect(last().selection).toMatchObject({
    timing_recorded: true,
    choice_latency_ms: 900,
    choice_latency_valid: true,
  })
})
