import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Worker as NodeWorker } from 'node:worker_threads'
import { afterEach, expect, it, vi } from 'vitest'

const html = readFileSync(new URL('../scripts/ipad-speech-feasibility.html', import.meta.url), 'utf8')
type W = Window & typeof globalThis
type Doc = { window: W & { close(): void }; reconfigure(options: { windowTop: Window }): void }
const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (html: string, options: { url: string; runScripts: 'dangerously'; beforeParse(window: W): void }) => Doc
}
const windows: Doc['window'][] = []
afterEach(() => { for (const w of windows.splice(0)) w.close() })
const correct = {samples: 16000, checksum: -6303, simd: true}

function fixture(options: { secure?: boolean; url?: string; native?: boolean; worker?: boolean } = {}) {
  let online = true, hidden = false, now = 0
  const timers = new Map<number, () => void>()
  const workers: FakeWorker[] = []
  const revoke = vi.fn()
  const neverCall = vi.fn(() => { throw Error('no capture or native recognition') })
  class FakeWorker {
    onmessage: ((event: {data: unknown}) => void) | null = null
    onerror: (() => void) | null = null
    terminate = vi.fn()
    postMessage = vi.fn()
    constructor() { workers.push(this) }
  }
  class Engine {
    static available = neverCall
    constructor() { neverCall() }
    get processLocally() { return true }
  }
  const source: string[] = []
  const doc = new JSDOM(html, {
    url: options.url ?? 'https://fictional.invalid/',
    runScripts: 'dangerously',
    beforeParse(w) {
      Object.defineProperty(w, 'isSecureContext', { value: options.secure !== false })
      Object.defineProperty(w.navigator, 'onLine', { get: () => online })
      Object.defineProperty(w.document, 'hidden', { get: () => hidden })
      Object.defineProperty(w.performance, 'now', { value: () => now })
      Object.defineProperty(w, 'SpeechRecognition', { value: options.native ? Engine : undefined })
      Object.defineProperty(w.navigator, 'mediaDevices', { value: {getUserMedia: neverCall} })
      Object.defineProperty(w, 'Worker', { value: options.worker === false ? undefined : FakeWorker })
      Object.defineProperty(w, 'Blob', { value: class {
        constructor(parts: string[]) { source.push(parts.join('')) }
      }})
      Object.defineProperty(w.URL, 'createObjectURL', { value: () => 'blob:https://fictional.invalid/synthetic' })
      Object.defineProperty(w.URL, 'revokeObjectURL', { value: revoke })
      const normalSet = w.setTimeout.bind(w), normalClear = w.clearTimeout.bind(w)
      Object.defineProperty(w, 'setTimeout', { value: (fn: TimerHandler, delay?: number) => {
        if (delay === 5000 && typeof fn === 'function') { timers.set(999_001, () => fn()); return 999_001 }
        return normalSet(fn, delay)
      } })
      Object.defineProperty(w, 'clearTimeout', { value: (n: number) => { if (!timers.delete(n)) normalClear(n) } })
    },
  })
  const w = doc.window
  windows.push(w)
  const button = (name: string) => w.document.getElementById(name) as HTMLButtonElement
  const text = (name: string) => w.document.getElementById(name)!.textContent
  const checkbox = w.document.getElementById('offline') as HTMLInputElement
  function confirm(value = true) { checkbox.checked = value; checkbox.dispatchEvent(new w.Event('change')) }
  function network(value: boolean) { online = value; w.dispatchEvent(new w.Event(value ? 'online' : 'offline')) }
  function visibility(value: boolean) { hidden = value; w.document.dispatchEvent(new w.Event('visibilitychange')) }
  function start() { network(false); confirm(); button('run').click(); return workers.at(-1)! }
  return {w, button, text, confirm, network, visibility, start, workers, revoke, neverCall, timers, source,
    advance(ms: number) { now += ms }, frame() { doc.reconfigure({windowTop: {} as Window}) } }
}

it('pins the one script to CSP, refuses network/media and has no capture/speech/storage submission APIs', () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]
  expect(html).toContain("script-src 'sha256-" + createHash('sha256').update(script).digest('base64') + "' 'wasm-unsafe-eval'")
  for (const directive of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "media-src 'none'", "worker-src blob:"]) expect(html).toContain(directive)
  expect(script).not.toMatch(/\b(?:getUserMedia|available|install|fetch|sendBeacon|XMLHttpRequest|WebSocket|MediaRecorder|SpeechRecognition)\s*\(|\b(?:localStorage|sessionStorage|indexedDB|caches)\b/)
  expect(html.match(/<script>/g)).toHaveLength(1)
})
it('reports actual static native controls but never constructs or invokes them or microphone APIs', () => {
  const absent = fixture()
  expect(absent.text('native')).toBe('Required controls missing')
  const present = fixture({native: true})
  expect(present.text('native')).toContain('present (not exercised)')
  expect(present.text('audio')).toContain('Audio input API present')
  present.start().onmessage!({data: correct})
  expect(present.neverCall).not.toHaveBeenCalled()
})
it('requires secure top-level page, offline browser and explicit adult confirmation', () => {
  const f = fixture()
  f.confirm()
  expect(f.button('run').disabled).toBe(true)
  f.confirm(false); f.network(false)
  expect(f.button('run').disabled).toBe(true)
  f.confirm()
  expect(f.button('run').disabled).toBe(false)
  f.frame(); f.button('run').click()
  expect(f.workers).toHaveLength(0)
  const insecure = fixture({secure:false}); insecure.start()
  expect(insecure.workers).toHaveLength(0)
  const file = fixture({url:'file:///tmp/test.html'}); file.start()
  expect(file.workers).toHaveLength(0)
})
it('gives a clear unsupported label and makes no attempt without Worker', () => {
  const f = fixture({worker:false}); f.network(false); f.confirm()
  expect(f.text('wasm')).toContain('missing')
  expect(f.button('run').disabled).toBe(true)
  expect(f.workers).toHaveLength(0)
})
it('passes only exact numeric aggregate and retains its non-private result after reconnect for reporting', () => {
  const f = fixture(), worker = f.start()
  const [buffer, transfers] = worker.postMessage.mock.calls[0]!
  expect(new Int16Array(buffer).length).toBe(16000)
  expect(Array.from(new Int16Array(buffer)).reduce((a,b) => a+b,0)).toBe(-6303)
  expect(transfers).toEqual([buffer])
  worker.onmessage!({data:correct})
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(f.revoke).toHaveBeenCalledOnce()
  expect(f.text('result')).toContain('Passed with invented numbers')
  expect(f.text('result')).toContain('speech recognition and model: not used')
  f.network(true); f.visibility(true); f.visibility(false)
  expect(f.text('result')).toContain('Passed with invented numbers')
  f.button('cancel').click()
  expect(f.text('result')).toBe('No result yet.')
})
it.each([{...correct, checksum: 1},{...correct, extra:1},{...correct, simd:'true'},{error:true}])('rejects invalid Worker aggregate %#', data => {
  const f = fixture(), worker = f.start()
  worker.onmessage!({data})
  expect(f.text('result')).toContain('Unavailable or failed')
  expect(f.text('result')).not.toContain('Passed')
})
it.each(['reconnect','withdraw','hide','cancel','deadline','elapsed'])('terminates, revokes and ignores stale results after %s', reason => {
  const f = fixture(), worker = f.start(), callback = worker.onmessage!
  if (reason === 'reconnect') f.network(true)
  if (reason === 'withdraw') f.confirm(false)
  if (reason === 'hide') f.visibility(true)
  if (reason === 'cancel') f.button('cancel').click()
  if (reason === 'deadline') f.timers.get(999_001)!()
  if (reason === 'elapsed') f.advance(5001)
  callback({data:correct})
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(f.revoke).toHaveBeenCalledOnce()
  expect(f.text('result')).toBe('No result yet.')
})
it('executes the exact original Worker source in a disposable native worker with real WASM and invented PCM only', async () => {
  const f = fixture(), stub = f.start()
  const source = f.source[0]!
  const [buffer] = stub.postMessage.mock.calls[0]!
  const worker = new NodeWorker("const {parentPort}=require('node:worker_threads');global.self={postMessage:(x)=>parentPort.postMessage(x)};\n"+source+"\nparentPort.on('message',data=>self.onmessage({data}));", {eval:true})
  try {
    const answer = await new Promise<unknown>((resolve,reject) => {
      const timer = setTimeout(() => reject(Error('fictional test timeout')), 3000)
      worker.once('message', value => { clearTimeout(timer); resolve(value) })
      worker.once('error', error => { clearTimeout(timer); reject(error) })
      worker.postMessage(buffer, [buffer])
    })
    expect(answer).toEqual({samples:16000, checksum:-6303, simd:expect.any(Boolean)})
  } finally { await worker.terminate(); f.button('cancel').click() }
})
