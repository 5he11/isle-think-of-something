// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Harbour, Decoration } from './Harbour'
import { App } from './App'
import { initialAdventure } from './adventure'
import { defaultSettings, type Game } from './domain/types'
import { approvedPrompts } from './content/prompts'
import catalogue from './content/cosmetics.json'

function sample(): Game {
  const profile_id = crypto.randomUUID()
  return {
    profile_id,
    settings: { ...defaultSettings },
    resume: null,
    support: {},
    seen: [],
    adventure: initialAdventure(profile_id),
    prompts: approvedPrompts(true),
  }
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
beforeEach(() => {
  window.scrollTo = vi.fn()
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
})
it('T07 T56 late receipt cannot change Stop or reveal a flag', async () => {
  const game = sample()
  let send: () => void = () => {}
  const late = new Promise<void>((resolve) => {
    send = resolve
  })
  const calls: string[] = []
  vi.stubGlobal('fetch', async (path: string, opts: RequestInit) => {
    calls.push(path)
    if (path === '/api/game') return Response.json(game)
    const { round } = JSON.parse(String(opts.body))
    if (round.stage === 'CHILD_COMPLETE') await late
    return Response.json({
      revision: round.revision + 1,
      offer: round.stage === 'CHILD_COMPLETE' ? 'flag_symbols_v1' : null,
      adventure: game.adventure,
    })
  })
  const { container } = render(<App />)
  await screen.findByText('Start a visit')
  click('Start a visit')
  click(/^Idea Basket/)
  click(/^Story /)
  click('Draw a topic')
  click('Lots')
  fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'A shell' } })
  click('Add idea')
  click("I'm done for now")
  click('Finish without choosing')
  await waitFor(() => expect(calls.filter((p) => p === '/api/checkpoint')).toHaveLength(5))
  click('Stop')
  expect(screen.getByText('Stopped.')).toBeTruthy()
  expect(container.textContent).not.toMatch(/saved|safe/)
  send()
  await screen.findByText('Your ideas are saved.')
  expect(calls).not.toContain('/api/reveal')
  expect(container.textContent).not.toMatch(
    /another round|keep playing|almost|close to|unlock|flag|choice|badge/i,
  )
  expect(screen.getByText('Stopped.')).toBeTruthy()
})
it('T23 T53 every decoration offers at most three options and a quiet exit', () => {
  for (const pool of catalogue.pools) {
    const home = vi.fn(),
      stop = vi.fn()
    const { container, unmount } = render(
      <Decoration pool={pool.id} firstShow stop={stop} home={home} apply={vi.fn()} />,
    )
    expect(container.querySelectorAll('.choices button')).toHaveLength(3)
    click('Choose later')
    expect(home).toHaveBeenCalledOnce()
    click('Stop')
    expect(stop).toHaveBeenCalledOnce()
    unmount()
  }
})
it.each(catalogue.pools)('T50 $name options have accessible names and work by keyboard', async (pool) => {
  const user = userEvent.setup()
  const tabOrder = ['Skip', 'Stop']
  // A successful choice leaves this screen. Start a fresh offer for each option.
  for (const option of pool.options) {
    const apply = vi.fn().mockResolvedValue(undefined)
    const { unmount } = render(
      <Decoration pool={pool.id} firstShow stop={vi.fn()} home={vi.fn()} apply={apply} />,
    )
    expect(screen.getByRole('heading', { name: pool.name })).toBeTruthy()
    tabOrder.push(option.name)
    for (const name of tabOrder) {
      await user.tab()
      expect(document.activeElement).toBe(screen.getByRole('button', { name }))
    }
    await user.keyboard('{Enter}')
    expect(apply.mock.calls).toEqual([[option.id]])
    unmount()
  }
})
it('T28 T29 T51 hide, quiet and reduce motion leave choices intact', () => {
  const game = sample()
  game.adventure!.offered_pools = ['flag_symbols_v1']
  const props = { game, start: vi.fn(), gate: vi.fn(), stop: vi.fn(), choose: vi.fn() }
  const { container, rerender } = render(<Harbour {...props} />)
  expect(container.querySelector('.motion')).toBeTruthy()
  for (const change of [
    { reduced_motion: true },
    { animations_enabled: false },
    { reward_notifications_enabled: false },
    { island_visible: false },
    { reward_system_enabled: false },
  ]) {
    game.settings = { ...defaultSettings, ...change }
    rerender(<Harbour {...props} />)
    expect(container.querySelector('.motion')).toBeFalsy()
    if (!game.settings.island_visible || !game.settings.reward_system_enabled)
      expect(screen.queryByText('Explorer Book')).toBeNull()
    expect(screen.getByText('Start a visit')).toBeTruthy()
  }
  game.settings = { ...defaultSettings }
  rerender(<Harbour {...props} />)
  click('Decorate')
  click('Flag symbol')
  expect(props.choose).toHaveBeenCalledWith('flag_symbols_v1')
})

it('#46 Stop works with the harbour animation active and leaves the island intact', async () => {
  const game = sample()
  const before = structuredClone(game)
  const stop = vi.fn()
  const { container } = render(
    <Harbour game={game} start={vi.fn()} choose={vi.fn()} stop={stop} gate={vi.fn()} />,
  )
  expect(container.querySelector('.motion')).toBeTruthy()
  click('Stop')
  expect(stop).toHaveBeenCalledOnce()
  expect(game).toEqual(before)
})

it('T06 Stop also takes priority over an opening request and an offline retry', async () => {
  let resolve!: (r: Response) => void
  const first = new Promise<Response>((r) => {
    resolve = r
  })
  const load = vi
    .fn()
    .mockReturnValueOnce(first)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json(sample()))
  vi.stubGlobal('fetch', load)
  render(<App />)
  click('Stop')
  expect(screen.getByText('Stopped.')).toBeTruthy()
  resolve(Response.json(sample()))
  await first
  await waitFor(() => expect(screen.getByText('Stopped.')).toBeTruthy())
  expect(screen.queryByText('Start a visit')).toBeNull()
  click('Back to the harbour')
  await screen.findByText('Connection needed')
  click('Stop')
  expect(screen.getByText('Stopped.')).toBeTruthy()
  click('Back to the harbour')
  await screen.findByText('Start a visit')
  expect(load).toHaveBeenCalledTimes(3)
})

it('C01 The adult screen relocks at the server deadline before 30 minutes', async () => {
  vi.stubGlobal('fetch', async (path: string) => {
    if (path === '/api/game') return Response.json(null)
    if (path === '/api/parent/login') return Response.json({ token: 'local-test', validForMs: 3000 })
    if (path === '/api/parent/logout') return Response.json({ ok: true })
    throw Error('unexpected path')
  })
  render(<App />)
  await screen.findByText('Parent setup')
  click('Parent setup')
  vi.useFakeTimers()
  try {
    fireEvent.change(screen.getByLabelText('Parent PIN'), { target: { value: '246810' } })
    await act(async () => {
      click('Unlock')
    })
    expect(screen.getByText('Set up your private island')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(3001)
    })
    expect(screen.getByLabelText('Parent PIN')).toBeTruthy()
    expect(screen.queryByText('Set up your private island')).toBeNull()
    expect(screen.getByText(/Parent Mode has locked/)).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

it.each(['login', 'family'])(
  'C01 cancelling a slow %s request keeps a reopened PIN form locked',
  async (delayed) => {
    const game = sample()
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const calls: string[] = []
    vi.stubGlobal('fetch', async (path: string) => {
      const route = path.split('?')[0].split('/').pop()!
      calls.push(route)
      if (route === delayed) await held
      if (route === 'game') return Response.json(game)
      if (route === 'login') return Response.json({ token: 'local-test', validForMs: 30000 })
      if (route === 'family') return Response.json({ rounds: [] })
      if (route === 'logout') return Response.json({ ok: true })
      throw Error('Unexpected request')
    })
    render(<App />)
    await screen.findByText('Parent Mode')
    click('Parent Mode')
    fireEvent.change(screen.getByLabelText('Parent PIN'), { target: { value: 'Island test!' } })
    click('Unlock')
    await waitFor(() => expect(calls).toContain(delayed))
    click('Cancel')
    click('Parent Mode')
    await act(async () => {
      release()
    })
    expect(screen.getByLabelText('Parent PIN')).toBeTruthy()
    expect(screen.queryByText('Lock and exit')).toBeNull()
    expect(calls.filter((p) => p === 'logout')).toHaveLength(1)
    if (delayed === 'login') expect(calls).not.toContain('family')
  },
)
