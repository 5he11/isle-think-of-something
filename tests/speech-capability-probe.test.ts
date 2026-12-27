import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync(new URL('../scripts/speech-capability-probe.html', import.meta.url), 'utf8')
type ProbeWindow = Window & typeof globalThis
type Options = { langs: string[]; processLocally: boolean; quality?: 'dictation' | 'command' }
type Result = { results: Array<{ isFinal: boolean; 0: { transcript: string } }> }
type Doc = { window: ProbeWindow & { close(): void }; reconfigure(options: { windowTop: Window }): void }
const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (html: string, options: {
    url: string; runScripts: 'dangerously'; beforeParse(window: ProbeWindow): void
  }) => Doc
}
const windows: Doc['window'][] = []
afterEach(() => {
  for (const w of windows.splice(0)) w.close()
})

function fixture(settings: { url?: string; supported?: boolean; secure?: boolean; honorsLocal?: boolean; legacy?: boolean; advanceOnLocalMs?: number; advanceOnSecondLocalReadMs?: number; startThrows?: boolean } = {}) {
  let online = true, hidden = false, now = 0
  let states: Record<string, string> = { dictation: 'available', command: 'available' }
  const available = vi.fn(async (opts: Options) => states[opts.quality ?? 'dictation'])
  const install = vi.fn(async (_opts: Options) => true)
  const starts = vi.fn()
  const aborts = vi.fn()
  const deadlines = new Map<number, () => void>()
  let nextTimer = 1_000_000
  const deadlineMs: number[] = []
  class Engine {
    static available = available
    static install = install
    private local = false
    private localReads = 0
    private level: 'dictation' | 'command' = 'command'
    lang = ''
    onresult: ((e: Result) => void) | null = null
    onerror: (() => void) | null = null
    onend: (() => void) | null = null
    onnomatch: (() => void) | null = null
    onaudiostart: (() => void) | null = null
    get processLocally() {
      if (this.local && ++this.localReads === 2) now += settings.advanceOnSecondLocalReadMs ?? 0
      return this.local
    }
    set processLocally(v: boolean) {
      if (settings.honorsLocal !== false) this.local = v
      if (v) now += settings.advanceOnLocalMs ?? 0
    }
    get quality() { return this.level }
    set quality(v: 'dictation' | 'command') { this.level = v }
    start() { starts(this); if (settings.startThrows) throw new Error('synthetic native refusal') }
    abort() { aborts(this) }
  }
  if (settings.legacy) Reflect.deleteProperty(Engine.prototype, 'quality')
  const doc = new JSDOM(html, {
    url: settings.url ?? 'file:///private/fictional-probe.html',
    runScripts: 'dangerously',
    beforeParse(window) {
      Object.defineProperty(window, 'isSecureContext', { get: () => settings.secure !== false })
      Object.defineProperty(window.navigator, 'onLine', { get: () => online })
      Object.defineProperty(window.document, 'hidden', { get: () => hidden })
      Object.defineProperty(window.performance, 'now', { value: () => now })
      const normalSet = window.setTimeout.bind(window)
      const normalClear = window.clearTimeout.bind(window)
      Object.defineProperty(window, 'setTimeout', {
        value: (fn: TimerHandler, delay?: number, ...args: unknown[]) => {
          if ((delay === 10_000 || delay === 20_000) && typeof fn === 'function') {
            const id = nextTimer++
            deadlineMs.push(delay)
            deadlines.set(id, () => fn(...args))
            return id
          }
          return normalSet(fn, delay, ...args)
        },
      })
      Object.defineProperty(window, 'clearTimeout', {
        value: (id?: number) => {
          if (typeof id !== 'number' || !deadlines.delete(id)) normalClear(id)
        },
      })
      if (settings.supported !== false) Object.defineProperty(window, 'SpeechRecognition', { value: Engine, configurable: true })
    },
  })
  const w = doc.window
  windows.push(w)
  const button = (id: string) => w.document.getElementById(id) as HTMLButtonElement
  const status = () => w.document.getElementById('status')!.textContent
  const result = () => w.document.getElementById('result')!.textContent
  const mode = () => w.document.getElementById('availability')!.textContent
  const confirm = (value: boolean) => {
    const box = w.document.getElementById('offline') as HTMLInputElement
    box.checked = value
    box.dispatchEvent(new w.Event('change'))
  }
  const network = (value: boolean) => {
    online = value
    w.dispatchEvent(new w.Event(value ? 'online' : 'offline'))
  }
  const visibility = (value: boolean) => {
    hidden = value
    w.document.dispatchEvent(new w.Event('visibilitychange'))
  }
  const check = async () => {
    button('check').click()
    await vi.waitFor(() => expect(button('check').disabled).toBe(false))
  }
  const readyOffline = async () => {
    await check()
    network(false)
    confirm(true)
    expect(button('listen').disabled).toBe(false)
  }
  const recognize = async () => {
    await readyOffline()
    button('listen').click()
    await vi.waitFor(() => expect(starts).toHaveBeenCalledTimes(1))
    return starts.mock.calls[0]?.[0] as Engine
  }
  return {
    w, button, status, result, mode, available, install, starts, aborts, deadlines, deadlineMs,
    advance(ms: number) { now += ms },
    check, network, confirm, visibility, readyOffline, recognize,
    frame() { doc.reconfigure({ windowTop: {} as Window }) },
    states(next: Record<string, string>) { states = next },
  }
}
const finalText = (isFinal: boolean, transcript = 'Blue shells beside a green kite'): Result => ({
  results: [{ isFinal, 0: { transcript } }],
})

describe('standalone adult speech capability preflight (not actual native recognition)', () => {
  it('contains only local hashed script; the page cannot fetch, record or persist data', () => {
    const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]
    const hash = createHash('sha256').update(script).digest('base64')
    expect(html).toContain("default-src 'none'; connect-src 'none'")
    expect(html).toContain("script-src 'sha256-" + hash + "'")
    expect(html).not.toMatch(/<script\s+src=|<form|<iframe|<link\s+rel=/i)
    expect(script).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|MediaRecorder)\b/)
  })

  it.each([
    { url: 'https://family.invalid/probe.html' },
    { url: 'file://fictional-remote.invalid/share/probe.html' },
    { url: 'file:////fictional-server/share/probe.html' },
    { url: 'file:///%2f%2ffictional-server/share/probe.html' },
    { url: 'file:///%5c%5cfictional-server/share/probe.html' },
    { url: 'http://localhost:8123/probe.html' },
    { secure: false },
    { supported: false },
  ])('refuses a remote, insecure or unsupported page %o', async settings => {
    const f = fixture(settings)
    f.button('check').click()
    f.network(false); f.confirm(true); f.button('listen').click()
    expect(f.available).not.toHaveBeenCalled()
    expect(f.install).not.toHaveBeenCalled()
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
  })

  it('refuses a secure page when placed in a frame, without checking the engine', () => {
    const f = fixture({ url: 'http://127.0.0.1:8123/probe.html' })
    expect(f.button('check').disabled).toBe(false)
    f.frame()
    f.button('check').click()
    expect(f.available).not.toHaveBeenCalled()
    expect(f.install).not.toHaveBeenCalled()
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
  })

  it.each(['http://127.0.0.1:8123/probe.html', 'http://[::1]:8123/probe.html'])('permits only fixed numeric loopback in a top-level secure page: %s', async url => {
    const f = fixture({ url })
    await f.check()
    expect(f.available).toHaveBeenCalledTimes(1)
    expect(f.starts).not.toHaveBeenCalled()
  })

  it('only starts upon explicit offline confirmation and local dictation availability', async () => {
    const f = fixture()
    expect(f.available).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
    await f.check()
    expect(f.available).toHaveBeenCalledWith({ langs: ['en-GB'], processLocally: true, quality: 'dictation' })
    f.confirm(true)
    expect(f.button('listen').disabled).toBe(true)
    f.network(false)
    expect(f.button('listen').disabled).toBe(false)
    f.button('listen').click()
    await vi.waitFor(() => expect(f.starts).toHaveBeenCalledTimes(1))
    const session = f.starts.mock.calls[0][0]
    expect(session.lang).toBe('en-GB')
    expect(session.processLocally).toBe(true)
    expect(session.quality).toBe('dictation')
    session.onresult?.(finalText(false))
    expect(f.result()).toBe('')
    session.onresult?.(finalText(true))
    expect(f.result()).toBe('Blue shells beside a green kite')
    expect(f.status()).toContain('recognizable, unrelated, or no final words')
    expect(f.aborts).toHaveBeenCalledTimes(1)
    expect(f.deadlines.size).toBe(0)
    expect(f.button('cancel').disabled).toBe(false)
    f.network(true)
    expect(f.result()).toBe('')
    expect(f.button('listen').disabled).toBe(true)
  })

  it('uses the game’s command fallback only if dictation is unavailable', async () => {
    const f = fixture()
    f.states({ dictation: 'unavailable', command: 'available' })
    const session = await f.recognize()
    expect(session.quality).toBe('command')
    expect(session.processLocally).toBe(true)
    expect(f.available.mock.calls.map(([v]) => v.quality)).toEqual(['dictation', 'command', 'dictation', 'command'])
    expect(f.install).not.toHaveBeenCalled()
  })

  it('displays the fresh offline mode when availability changes after disconnection', async () => {
    const f = fixture()
    await f.readyOffline()
    f.states({ dictation: 'downloadable', command: 'available' })
    f.button('listen').click()
    await vi.waitFor(() => expect(f.starts).toHaveBeenCalledTimes(1))
    expect(f.starts.mock.calls[0][0].quality).toBe('command')
    expect(f.mode()).toBe('Selected offline mode: command.')
    f.starts.mock.calls[0][0].onresult?.(finalText(true, 'unrelated invented words'))
    expect(f.status()).toContain('recognizable, unrelated, or no final words')
    expect(f.mode()).toBe('Selected offline mode: command.')
  })

  it('selects and reports an older local engine without a quality setting', async () => {
    const f = fixture({ legacy: true })
    const session = await f.recognize()
    expect('quality' in session).toBe(false)
    expect(f.available.mock.calls.map(([v]) => v)).toEqual([
      { langs: ['en-GB'], processLocally: true }, { langs: ['en-GB'], processLocally: true },
    ])
    expect(f.mode()).toBe('Selected offline mode: legacy (no quality setting).')
  })

  it('requests a browser model only upon an explicit connected download action; never starts capture', async () => {
    const f = fixture()
    f.states({ dictation: 'downloadable', command: 'unavailable' })
    await f.check()
    expect(f.install).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
    f.network(false)
    expect(f.button('install').disabled).toBe(true)
    f.network(true)
    f.install.mockImplementationOnce(async () => {
      f.states({ dictation: 'available', command: 'available' })
      return true
    })
    f.button('install').click()
    await vi.waitFor(() => expect(f.button('check').disabled).toBe(false))
    expect(f.install).toHaveBeenCalledExactlyOnceWith({ langs: ['en-GB'], processLocally: true, quality: 'dictation' })
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
  })

  it('cancelling an in-flight browser model request requires a new availability check', async () => {
    const f = fixture()
    f.states({ dictation: 'downloadable', command: 'unavailable' })
    await f.check()
    let finish!: (value: boolean) => void
    f.install.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('install').click()
    f.button('cancel').click()
    expect(f.button('install').disabled).toBe(true)
    expect(f.status()).toContain('may continue separately')
    finish(true)
    await Promise.resolve()
    expect(f.install).toHaveBeenCalledTimes(1)
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.button('install').disabled).toBe(true)
  })

  it('does not start if the selected engine ignores processLocally', async () => {
    const f = fixture({ honorsLocal: false })
    await f.readyOffline()
    f.button('listen').click()
    await vi.waitFor(() => expect(f.status()).toContain('could not start'))
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.result()).toBe('')
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
  })

  it('does not start after cancellation while verifying the offline pack', async () => {
    const f = fixture()
    await f.readyOffline()
    let finish!: (v: string) => void
    f.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('listen').click()
    f.button('cancel').click()
    finish('available')
    await vi.waitFor(() => expect(f.status()).toContain('cancelled'))
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.result()).toBe('')
  })

  it.each(['cancel', 'reconnect', 'hide', 'withdraw'] as const)('aborts active capture and ignores a late final result on %s', async action => {
    const f = fixture()
    const session = await f.recognize()
    const late = session.onresult!
    if (action === 'cancel') f.button('cancel').click()
    if (action === 'reconnect') f.network(true)
    if (action === 'hide') f.visibility(true)
    if (action === 'withdraw') f.confirm(false)
    expect(f.aborts).toHaveBeenCalledTimes(1)
    late(finalText(true))
    expect(f.result()).toBe('')
  })

  it('bounds a hung initial capability query without requesting audio or trusting a late reply', async () => {
    const f = fixture()
    let finish!: (value: string) => void
    f.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('check').click()
    expect(f.deadlineMs).toEqual([10_000])
    ;[...f.deadlines.values()][0]()
    expect(f.deadlines.size).toBe(0)
    expect(f.status()).toContain('capability check timed out')
    finish('available')
    await Promise.resolve()
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.button('listen').disabled).toBe(true)
    expect(f.button('check').disabled).toBe(false)
  })

  it('bounds even a hung pre-capture availability check and rejects its late result', async () => {
    const f = fixture()
    await f.readyOffline()
    let finish!: (v: string) => void
    f.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('listen').click()
    expect(f.deadlineMs).toEqual([10_000, 20_000])
    expect(f.deadlines.size).toBe(1)
    ;[...f.deadlines.values()][0]()
    expect(f.deadlines.size).toBe(0)
    expect(f.aborts).toHaveBeenCalledTimes(1)
    finish('available')
    await Promise.resolve()
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.result()).toBe('')
    expect(f.status()).toContain('20-second local attempt ended')
    expect(f.button('check').disabled).toBe(false)
  })

  it('bounds a hung native start or microphone prompt, clearing the timer and fencing late callbacks', async () => {
    const f = fixture()
    const session = await f.recognize()
    const late = session.onresult!
    expect(f.deadlineMs).toEqual([10_000, 20_000])
    expect(f.deadlines.size).toBe(1)
    ;[...f.deadlines.values()][0]()
    expect(f.deadlines.size).toBe(0)
    expect(f.aborts).toHaveBeenCalledTimes(1)
    late(finalText(true))
    expect(f.result()).toBe('')
    expect(f.status()).toContain('20-second local attempt ended')
    expect(f.button('check').disabled).toBe(false)
  })

  it.each(['clear', 'withdraw'] as const)('allows immediate clearing of a completed transcript on %s', async action => {
    const f = fixture()
    const session = await f.recognize()
    const obsoleteDeadline = [...f.deadlines.values()][0]
    session.onresult?.(finalText(true))
    expect(f.result()).toContain('Blue shells')
    expect(f.button('cancel').disabled).toBe(false)
    expect(f.deadlines.size).toBe(0)
    obsoleteDeadline()
    expect(f.result()).toContain('Blue shells')
    if (action === 'clear') f.button('cancel').click()
    if (action === 'withdraw') f.confirm(false)
    expect(f.result()).toBe('')
    expect(f.button('cancel').disabled).toBe(true)
  })

  it('rejects an elapsed initial native check even when its queued timer has not fired', async () => {
    const f = fixture()
    await f.check()
    expect(f.mode()).toContain('dictation')
    let finish!: (value: string) => void
    f.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('check').click()
    expect(f.mode()).toContain('Checking installed local capability')
    expect(f.mode()).not.toContain('dictation')
    f.advance(10_001)
    expect(f.deadlines.size).toBe(1) // deliberately withhold the timer callback
    finish('available')
    await vi.waitFor(() => expect(f.status()).toContain('timed out'))
    expect(f.mode()).toBe('No installed local model was established by this check.')
    expect(f.deadlines.size).toBe(0)
    expect(f.button('listen').disabled).toBe(true)
  })

  it('rejects an elapsed offline availability await without falling back to another quality or starting', async () => {
    const f = fixture()
    await f.readyOffline()
    expect(f.mode()).toContain('dictation')
    let finish!: (value: string) => void
    f.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    f.button('listen').click()
    expect(f.mode()).toBe('Rechecking offline availability. No offline mode admitted yet.')
    f.advance(20_001)
    expect(f.deadlines.size).toBe(1)
    finish('unavailable')
    await vi.waitFor(() => expect(f.status()).toContain('20-second local attempt ended'))
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.available).toHaveBeenCalledTimes(2) // online check, first offline check; no command fallback
    expect(f.deadlines.size).toBe(0)
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
  })

  it('checks elapsed monotonic time again after setting local parameters, before native start', async () => {
    const f = fixture({ advanceOnLocalMs: 20_001 })
    await f.readyOffline()
    f.button('listen').click()
    await vi.waitFor(() => expect(f.status()).toContain('20-second local attempt ended'))
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
    expect(f.deadlines.size).toBe(0)
  })

  it('rechecks monotonic time after the final local-property verification, immediately before native start', async () => {
    const f = fixture({ advanceOnSecondLocalReadMs: 20_001 })
    await f.readyOffline()
    f.button('listen').click()
    await vi.waitFor(() => expect(f.status()).toContain('20-second local attempt ended'))
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
    expect(f.deadlines.size).toBe(0)
  })

  it('clears stale mode when the local API disappears before an explicit offline attempt', async () => {
    const f = fixture()
    await f.readyOffline()
    Reflect.deleteProperty(f.w, 'SpeechRecognition')
    f.button('listen').click()
    expect(f.starts).not.toHaveBeenCalled()
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
    expect(f.button('listen').disabled).toBe(true)
  })

  it('does not report an admitted offline mode after a synchronous native start refusal', async () => {
    const f = fixture({ startThrows: true })
    await f.readyOffline()
    f.button('listen').click()
    await vi.waitFor(() => expect(f.status()).toContain('could not start'))
    expect(f.starts).toHaveBeenCalledTimes(1)
    expect(f.mode()).toBe('No offline recognition mode was admitted.')
    expect(f.deadlines.size).toBe(0)
  })

  it.each(['result', 'audio', 'no-match', 'end', 'error'] as const)('rejects a late %s event while the overdue timer is withheld', async event => {
    const f = fixture()
    const session = await f.recognize()
    f.advance(20_001)
    expect(f.deadlines.size).toBe(1)
    if (event === 'result') session.onresult?.(finalText(true))
    if (event === 'audio') session.onaudiostart?.()
    if (event === 'no-match') session.onnomatch?.()
    if (event === 'end') session.onend?.()
    if (event === 'error') session.onerror?.()
    expect(f.status()).toContain('20-second local attempt ended')
    expect(f.aborts).toHaveBeenCalledTimes(1)
    expect(f.deadlines.size).toBe(0)
    expect(f.result()).toBe('')
  })

  it('rechecks elapsed time at final transcript acceptance when extracting words crosses the limit', async () => {
    const f = fixture()
    const session = await f.recognize()
    f.advance(19_999)
    session.onresult?.({
      results: [{ isFinal: true, 0: { get transcript() {
        f.advance(2)
        return 'Blue shells beside a green kite'
      } } }],
    })
    expect(f.result()).toBe('')
    expect(f.status()).toContain('20-second local attempt ended')
    expect(f.aborts).toHaveBeenCalledTimes(1)
    expect(f.deadlines.size).toBe(0)
  })

  it('a no-match or error is not recognition and never starts another session automatically', async () => {
    const f = fixture()
    const session = await f.recognize()
    session.onnomatch?.()
    expect(f.status()).toContain('without final words')
    expect(f.result()).toBe('')
    expect(f.starts).toHaveBeenCalledTimes(1)
    expect(f.install).not.toHaveBeenCalled()
  })
})
