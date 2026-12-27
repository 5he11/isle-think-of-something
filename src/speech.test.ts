// @vitest-environment jsdom
import { afterEach, it, expect, vi } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import { useSpeech } from './child/speech'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('Hidden documents cannot begin recognition or receive a result before visibilitychange runs', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const receive = vi.fn()
  const start = vi.fn()
  const abort = vi.fn()
  let session!: Local
  class Local {
    static available = vi.fn(async () => 'available')
    get processLocally() {
      return true
    }
    set processLocally(_flag: boolean) {}
    onresult: ((event: unknown) => void) | null = null
    start() {
      start()
      session = this
    }
    abort = abort
  }
  vi.stubGlobal('SpeechRecognition', Local)
  const { result } = renderHook(() => useSpeech(true, receive))
  await act(async () => {
    const pending = result.current.listen()
    hidden.mockReturnValue(true)
    await pending
    await result.current.listen()
  })
  expect(Local.available).toHaveBeenCalledOnce()
  expect(start).not.toHaveBeenCalled()
  expect(abort).toHaveBeenCalledOnce()
  hidden.mockReturnValue(false)
  await act(async () => result.current.listen())
  expect(start).toHaveBeenCalledOnce()
  hidden.mockReturnValue(true)
  act(() => session.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'ignored' } }] }))
  expect(receive).not.toHaveBeenCalled()
  expect(result.current.raw).toBe('')
  expect(result.current.phase).toBe('idle')
  expect(abort).toHaveBeenCalledTimes(2)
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

it('An engine that ignores the local-only setting never starts recognition', async () => {
  const start = vi.fn()
  const abort = vi.fn()
  class IgnoresLocal {
    static available = vi.fn(async () => 'available')
    get processLocally() {
      return false
    }
    set processLocally(_flag: boolean) {}
    start = start
    abort = abort
  }
  vi.stubGlobal('SpeechRecognition', IgnoresLocal)
  const receive = vi.fn()
  const { result } = renderHook(() => useSpeech(true, receive))
  await act(async () => result.current.listen())
  expect(IgnoresLocal.available).toHaveBeenCalledWith({ langs: ['en-GB'], processLocally: true })
  expect(start).not.toHaveBeenCalled()
  expect(abort).toHaveBeenCalledOnce()
  expect(result.current.phase).toBe('unavailable')
  expect(receive).not.toHaveBeenCalled()
})

it('A successful speech check after Pause or Stop cannot open a microphone', async () => {
  let finish!: (status: string) => void
  const available = new Promise<string>((resolve) => {
    finish = resolve
  })
  const start = vi.fn()
  const abort = vi.fn()
  class Waiting {
    static available = vi.fn(() => available)
    get processLocally() {
      return true
    }
    set processLocally(_flag: boolean) {}
    start = start
    abort = abort
  }
  vi.stubGlobal('SpeechRecognition', Waiting)
  const receive = vi.fn()
  const { result, rerender } = renderHook((active) => useSpeech(active, receive), { initialProps: true })
  let pending!: Promise<void>
  act(() => {
    pending = result.current.listen()
  })
  rerender(false)
  await act(async () => {
    finish('available')
    await pending
    await result.current.listen()
  })
  rerender(true)
  expect(Waiting.available).toHaveBeenCalledOnce()
  expect(start).not.toHaveBeenCalled()
  expect(abort).toHaveBeenCalledOnce()
  expect(result.current.phase).toBe('idle')
  expect(receive).not.toHaveBeenCalled()
})

function qualityEngine() {
  const start = vi.fn()
  const abort = vi.fn()
  class QualityEngine {
    static available = vi.fn(async (_options: { quality: string }) => 'available')
    static install = vi.fn()
    lang = ''
    quality = 'command'
    get processLocally() {
      return this.local
    }
    set processLocally(value: boolean) {
      this.local = value
    }
    private local = false
    start() {
      start(this.quality, this.processLocally)
    }
    abort = abort
  }
  vi.stubGlobal('SpeechRecognition', QualityEngine)
  return { QualityEngine, start, abort }
}

it('prefers installed local dictation for free-form ideas and starts just that session', async () => {
  const { QualityEngine, start } = qualityEngine()
  const { result } = renderHook(() => useSpeech(true, vi.fn()))
  await act(async () => result.current.listen())
  expect(QualityEngine.available.mock.calls).toEqual([
    [{ langs: ['en-GB'], processLocally: true, quality: 'dictation' }],
  ])
  expect(start).toHaveBeenCalledExactlyOnceWith('dictation', true)
  expect(QualityEngine.install).not.toHaveBeenCalled()
})

it.each(['unavailable', 'downloading', 'downloadable'])(
  'checks local short phrase support separately when dictation is %s',
  async (status) => {
    const { QualityEngine, start } = qualityEngine()
    QualityEngine.available.mockResolvedValueOnce(status)
    const { result } = renderHook(() => useSpeech(true, vi.fn()))
    await act(async () => result.current.listen())
    expect(QualityEngine.available.mock.calls).toEqual([
      [{ langs: ['en-GB'], processLocally: true, quality: 'dictation' }],
      [{ langs: ['en-GB'], processLocally: true, quality: 'command' }],
    ])
    expect(start).toHaveBeenCalledExactlyOnceWith('command', true)
    expect(QualityEngine.install).not.toHaveBeenCalled()
  },
)

it('does not use remote recognition or install either model when local packs are missing', async () => {
  const { QualityEngine, start } = qualityEngine()
  QualityEngine.available.mockResolvedValue('downloadable')
  const { result } = renderHook(() => useSpeech(true, vi.fn()))
  await act(async () => result.current.listen())
  expect(result.current.phase).toBe('unavailable')
  expect(QualityEngine.available).toHaveBeenCalledTimes(2)
  expect(QualityEngine.install).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

it('cancelling while checking local short phrases cannot start a late session', async () => {
  const { QualityEngine, start, abort } = qualityEngine()
  let finish!: (status: string) => void
  QualityEngine.available.mockResolvedValueOnce('unavailable').mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  const { result } = renderHook(() => useSpeech(true, vi.fn()))
  let pending!: Promise<void>
  await act(async () => {
    pending = result.current.listen()
  })
  expect(QualityEngine.available).toHaveBeenCalledTimes(2)
  await act(async () => {
    result.current.suspend()
    finish('available')
    await pending
  })
  expect(start).not.toHaveBeenCalled()
  expect(abort).toHaveBeenCalledOnce()
  expect(result.current.phase).toBe('idle')
})
