// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from '../App'
import { lock } from '../api'
import { initialAdventure } from '../adventure'
import { defaultSettings, type Family } from '../domain/types'

const profile_id = crypto.randomUUID()
const family: Family = {
  profile_id,
  settings: { ...defaultSettings, bank_reviewed: true, pseudonym: 'First session' },
  adventure: initialAdventure(profile_id),
  rounds: [],
  events: [],
  prompts: [],
}
const button = (name: string) => screen.getByRole('button', { name })
const gate = async () => fireEvent.click(await screen.findByRole('button', { name: 'Parent Mode' }))
const pin = () => screen.getByLabelText('Parent PIN') as HTMLInputElement
const unlock = () => {
  fireEvent.input(pin(), { target: { value: 'fixture1' } })
  button('Unlock').focus()
  fireEvent.click(button('Unlock'))
}
const renewal = () => screen.getByRole('link', { name: 'Open family sign-in separately' })

async function setup() {
  vi.stubGlobal('scrollTo', vi.fn())
  const read = vi.fn(async (_path: string) => Response.json(family))
  const login = vi.fn(async () => Response.json({ token: crypto.randomUUID(), validForMs: 60000 }))
  const settings = vi.fn(async () => Response.json({ settings_revision: 'next' }))
  vi.stubGlobal('fetch', async (path: string) => {
    if (path === '/api/game') return Response.json({ ...family, support: {}, resume: null, seen: [] })
    if (path === '/api/parent/login') return login()
    if (path === '/api/parent/logout') return Response.json({ ok: true })
    if (path === '/api/parent/settings') return settings()
    if (path.startsWith('/api/parent/family?')) return read(path)
    throw new Error('Unexpected fixture request')
  })
  render(<App />)
  await gate()
  return { read, login, settings }
}

afterEach(() => {
  cleanup()
  lock()
  vi.unstubAllGlobals()
})

it('C01 only a login refusal marks the PIN invalid, never a later session refusal', async () => {
  const { read, login } = await setup()
  login.mockResolvedValueOnce(Response.json({ error: 'Please check the PIN.' }, { status: 403 }))
  unlock()
  await screen.findByText('Please check the PIN.')
  expect(document.activeElement).toBe(pin())
  expect(pin().getAttribute('aria-invalid')).toBe('true')
  expect(read).not.toHaveBeenCalled()
  read.mockResolvedValueOnce(Response.json({ error: 'Please unlock Parent Mode.' }, { status: 403 }))
  unlock()
  await screen.findByText('Please unlock Parent Mode.')
  expect(pin().value).toBe('')
  expect(pin().getAttribute('aria-invalid')).toBe('false')
  expect(document.activeElement).toBe(pin())
  expect(screen.queryByRole('link')).toBeNull()
})

it('C01 renewal receives focus on a denied login and when a private view is relocked', async () => {
  const { login, settings } = await setup()
  login.mockResolvedValueOnce(
    new Response('Private denial', { status: 403, headers: { 'Content-Type': 'text/html' } }),
  )
  unlock()
  await waitFor(() => expect(document.activeElement).toBe(renewal()))
  expect(pin().getAttribute('aria-invalid')).toBe('false')
  expect(screen.queryByText('Private denial')).toBeNull()
  unlock()
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }, { timeout: 8000 }))
  settings.mockResolvedValueOnce(Response.json({ error: 'Expired' }, { status: 401 }))
  fireEvent.click(button('Save all settings'))
  await waitFor(() => expect(document.activeElement).toBe(renewal()))
  expect(pin().value).toBe('')
  expect(screen.queryByLabelText('Export pseudonym')).toBeNull()
})

it.each([false, true])(
  'C01 a late family read cannot replace or continue in a new session (paged %s)',
  async (paged) => {
    const { read } = await setup()
    unlock()
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }, { timeout: 8000 }))
    let finish!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => {
      finish = resolve
    })
    const page = { ...family, snapshot: 'first', more: paged }
    if (paged) read.mockResolvedValueOnce(Response.json(page))
    read.mockReturnValueOnce(pending)
    fireEvent.click(button('Save all settings'))
    await waitFor(() => expect(read).toHaveBeenCalledTimes(paged ? 3 : 2))
    fireEvent.click(button('Lock and exit'))
    await gate()
    read.mockResolvedValueOnce(
      Response.json({
        ...family,
        settings: { ...family.settings, pseudonym: 'Second session' },
      }),
    )
    unlock()
    await screen.findByText('Rounds · Second session')
    await act(async () => finish(Response.json(page)))
    expect(screen.getByText('Rounds · Second session')).toBeTruthy()
    expect(screen.queryByText('Rounds · First session')).toBeNull()
    expect(read.mock.calls.map(([path]) => path)).toEqual(
      (paged ? [0, 0, 1, 0] : [0, 0, 0]).map((i) => '/api/parent/family?page=' + i),
    )
  },
)

function historyEvent(type: 'pagehide' | 'pageshow', persisted = true) {
  fireEvent(window, new PageTransitionEvent(type, { persisted }))
}

it.each(['pagehide', 'pageshow'] as const)(
  'C01 C04 %s removes a cached private view even before the local deadline',
  async (type) => {
    const { login } = await setup()
    unlock()
    await screen.findByText('Rounds · First session', {}, { timeout: 8000 })
    historyEvent('pageshow', false)
    fireEvent(document, new Event('visibilitychange'))
    expect(button('Lock and exit')).toBeTruthy()

    historyEvent(type)
    expect(screen.queryByText('Rounds · First session')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Family data' })).toBeNull()
    expect(pin().value).toBe('')
    expect(screen.getByText(/Parent Mode has locked/)).toBeTruthy()
    expect(login).toHaveBeenCalledTimes(1)
    unlock()
    await screen.findByText('Rounds · First session')
    expect(login).toHaveBeenCalledTimes(2)
  },
)

it('C01 C04 navigation clears unsubmitted PINs and cancels an in-flight unlock', async () => {
  const { login, read } = await setup()
  fireEvent.input(pin(), { target: { value: 'test phrase' } })
  historyEvent('pagehide')
  expect(pin().value).toBe('')
  historyEvent('pageshow')
  let finish!: (response: Response) => void
  login.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  unlock()
  historyEvent('pagehide')
  historyEvent('pageshow')
  await act(async () => finish(Response.json({ token: crypto.randomUUID(), validForMs: 60000 })))
  expect(read).not.toHaveBeenCalled()
  expect(pin().value).toBe('')
  expect(pin().readOnly).toBe(false)
  unlock()
  await screen.findByText('Rounds · First session')
})
