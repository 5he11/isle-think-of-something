// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { initialAdventure } from './adventure'
import { defaultSettings, type Game } from './domain/types'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each(['before', 'after'])(
  'T06 T24 Stop and reopen the same flag choices when an old receipt arrives %s the next choice',
  async (arrival) => {
    vi.stubGlobal('scrollTo', vi.fn())
    const profile_id = crypto.randomUUID()
    const island = initialAdventure(profile_id)
    island.offered_pools = ['flag_symbols_v1']
    const game: Game = {
      profile_id,
      settings: defaultSettings,
      resume: null,
      support: {},
      seen: [],
      prompts: [],
      adventure: island,
    }
    let deliver!: () => void
    const held = new Promise<void>((resolve) => {
      deliver = resolve
    })
    vi.stubGlobal('fetch', async (path: string, options: RequestInit) => {
      if (path === '/api/game') return Response.json(game)
      if (path !== '/api/decorate') throw new Error('Unexpected route')
      const { item } = JSON.parse(String(options.body))
      // Both writes commit in order. Only delivery of the first response is slow.
      island.cosmetic_equipped.harbour_flag = item
      const receipt = Response.json(island)
      if (item === 'leaf') await held
      return receipt
    })
    const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
    function openFlags() {
      click('Decorate')
      click(/^Flag symbol/)
    }

    render(<App />)
    await screen.findByRole('button', { name: 'Decorate' })
    openFlags()
    click('Leaf')
    expect(island.cosmetic_equipped.harbour_flag).toBe('leaf')
    click('Stop')
    click('Back to the island')
    openFlags()
    if (arrival === 'before') {
      await act(async () => deliver())
      expect(screen.queryByRole('heading', { name: 'Flag symbol' })).toBeTruthy()
    }
    click('Sun')
    await screen.findByRole('button', { name: 'Decorate' })
    click('Decorate')
    expect(screen.queryByRole('button', { name: 'Flag symbol · Sun' })).toBeTruthy()
    if (arrival === 'after') await act(async () => deliver())
    expect(island.cosmetic_equipped.harbour_flag).toBe('sun')
    expect(screen.getByRole('button', { name: /^Flag symbol/ }).textContent).toBe('Flag symbol · Sun')
  },
)
