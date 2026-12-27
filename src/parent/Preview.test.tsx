// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initialAdventure } from '../adventure'
import { defaultSettings, type Family } from '../domain/types'
import { Preview } from './Controls'
import { Parent } from './Parent'

const first = 'Report for blue@example.test'
const second = 'Report for gold@example.test'
const review = (content: string, options: { file?: string; print?: boolean } = {}) => (
  <Preview output={{ content, ...options }} close={vi.fn()} reload={vi.fn()} />
)
const button = (name: string) => screen.getByRole('button', { name })
const acknowledgement = () =>
  screen.getByRole('checkbox', { name: /I have reviewed the warning/ }) as HTMLInputElement

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('requires a fresh review of different contents with the same filename and length', async () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:fixture'
      static revokeObjectURL = vi.fn()
    },
  )
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const options = { file: 'isle-records.md' }
  expect(first.length).toBe(second.length)
  const view = render(review(first, options))
  fireEvent.click(acknowledgement())
  await act(async () => {
    fireEvent.click(button('Download'))
  })
  expect(download).toHaveBeenCalledOnce()
  expect(screen.getByText('Download requested.')).toBeTruthy()
  vi.advanceTimersByTime(1000)

  view.rerender(review(second, options))
  expect(screen.getByText(second)).toBeTruthy()
  expect(acknowledgement().checked).toBe(false)
  expect(button('Download').hasAttribute('disabled')).toBe(true)
  expect(screen.queryByText('Download requested.')).toBeNull()
  expect(download).toHaveBeenCalledOnce()
})

it.each([
  {
    change: 'different text of the same length',
    content: second,
    print: false,
    action: 'Copy to clipboard',
  },
  { change: 'the same text for printing', content: first, print: true, action: 'Print' },
])('resets clipboard approval and success for $change', async ({ content, print, action }) => {
  const writeText = vi.fn(async () => {})
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const view = render(review(first, { print: false }))
  fireEvent.click(acknowledgement())
  fireEvent.click(button('Copy to clipboard'))
  await screen.findByText('Copied to the clipboard.')
  expect(writeText).toHaveBeenCalledWith(first)
  // A parent refresh that leaves the reviewed content and method intact keeps its receipt.
  view.rerender(review(first, { print: false }))
  expect(acknowledgement().checked).toBe(true)
  expect(screen.getByText('Copied to the clipboard.')).toBeTruthy()

  view.rerender(review(content, { print }))
  expect(screen.getByText(content)).toBeTruthy()
  expect(acknowledgement().checked).toBe(false)
  expect(button(action).hasAttribute('disabled')).toBe(true)
  expect(screen.queryByText('Copied to the clipboard.')).toBeNull()
  expect(writeText).toHaveBeenCalledOnce()
})

it('Family data removes the previous backup while a replacement is pending and after failure', async () => {
  const profile_id = crypto.randomUUID()
  const family: Family = {
    profile_id,
    settings: defaultSettings,
    adventure: initialAdventure(profile_id),
    rounds: [],
    events: [],
    prompts: [],
  }
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const requests = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ notes: first }))
    .mockReturnValueOnce(pending)
  vi.stubGlobal('fetch', requests)
  render(<Parent family={family} reload={vi.fn()} exit={vi.fn()} />)
  fireEvent.click(button('Family data'))
  const prepare = button('Prepare backup')
  fireEvent.click(prepare)
  await screen.findByText(/blue@example\.test/)
  fireEvent.click(acknowledgement())
  expect(button('Download').hasAttribute('disabled')).toBe(false)

  const expectNoBackup = () => {
    expect(screen.queryByText(/blue@example\.test/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /reviewed the warning/ })).toBeNull()
  }
  fireEvent.click(prepare)
  expect(requests.mock.calls.map(([path]) => path)).toEqual(['/api/parent/backup', '/api/parent/backup'])
  expect(prepare.hasAttribute('disabled')).toBe(true)
  expectNoBackup()
  finish(Response.json({ error: 'Backup unavailable.' }, { status: 503 }))
  await screen.findByText('Backup unavailable.')
  expect(prepare.hasAttribute('disabled')).toBe(false)
  expectNoBackup()
})
