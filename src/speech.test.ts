// @vitest-environment jsdom
import { afterEach, it, expect, vi } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import { useSpeech } from './child/speech'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('A browser with no per-session local-only control never offers a speech route', () => {
  const start = vi.fn()
  class RemoteOnly {
    static available = vi.fn(async () => 'available')
    start = start
  }
  vi.stubGlobal('SpeechRecognition', RemoteOnly)
  const { result } = renderHook(() => useSpeech(true, vi.fn()))
  expect(result.current.available).toBe(false)
  expect(RemoteOnly.available).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

it('An earlier local pack check cannot cancel a later session or revive speech after Stop', async () => {
  let fail!: (e: Error) => void
  const first = new Promise<string>((_, reject) => {
    fail = reject
  })
  const receive = vi.fn()
  const start = vi.fn()
  const abort = vi.fn()
  class Local {
    static available = vi.fn().mockReturnValueOnce(first).mockResolvedValue('available')
    private local = false
    get processLocally() {
      return this.local
    }
    set processLocally(flag: boolean) {
      this.local = flag
    }
    start = start
    abort = abort
  }
  vi.stubGlobal('SpeechRecognition', Local)
  const { result, rerender } = renderHook((active) => useSpeech(active, receive), { initialProps: true })
  let pending!: Promise<void>
  act(() => {
    pending = result.current.listen()
  })
  act(() => result.current.clear())
  await act(async () => {
    await result.current.listen()
  })
  expect(start).toHaveBeenCalledTimes(1)
  expect(abort).toHaveBeenCalledTimes(1)
  await act(async () => {
    fail(new Error('old request'))
    await pending
  })
  expect(result.current.phase).toBe('listening')
  expect(abort).toHaveBeenCalledTimes(1)
  rerender(false)
  expect(abort).toHaveBeenCalledTimes(2)
  expect(receive).not.toHaveBeenCalled()
  expect(result.current.phase).toBe('idle')
})
