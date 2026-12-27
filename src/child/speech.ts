import { useEffect, useRef, useState } from 'react'

// Never use a general-purpose recogniser. Both the local pack check and the
// per-session local-only setting are mandatory. Do not install a language pack.
type Quality = 'dictation' | 'command'
interface LocalSession {
  processLocally: boolean
  lang: string
  quality?: Quality
  onend: (() => void) | null
  onnomatch: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  onresult:
    ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  start(): void
  abort(): void
}
interface LocalEngine {
  new (): LocalSession
  available?(options: { langs: string[]; processLocally: true; quality?: Quality }): Promise<string>
}
function engine(): LocalEngine | undefined {
  const browser = window as Window & {
    SpeechRecognition?: LocalEngine
    webkitSpeechRecognition?: LocalEngine
  }
  const recogniser = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
  return typeof recogniser?.available === 'function' &&
    recogniser.prototype &&
    'processLocally' in recogniser.prototype
    ? recogniser
    : undefined
}

export function useSpeech(active: boolean, receive: (text: string) => void) {
  const [phase, setPhase] = useState<'idle' | 'listening' | 'missed' | 'unavailable'>('idle')
  const [raw, setRaw] = useState('')
  const current = useRef<LocalSession | null>(null)
  function release() {
    const session = current.current
    current.current = null
    if (session) {
      session.onend = session.onnomatch = session.onerror = session.onresult = null
      try {
        session.abort()
      } catch {
        /* already closed */
      }
    }
  }
  // Invalidate callbacks immediately, before React commits a pause or navigation.
  // The words already being reviewed belong to the draft and survive a pause.
  function suspend() {
    release()
    setPhase('idle')
  }
  function clear() {
    suspend()
    setRaw('')
  }
  useEffect(() => {
    if (!active) suspend()
    return release
  }, [active])
  async function listen() {
    if (!active || document.hidden || current.current || raw) return
    const Engine = engine()
    if (!Engine?.available) {
      setPhase('unavailable')
      return
    }
    const lang = 'en-GB'
    let session: LocalSession | null = null
    try {
      session = new Engine()
      current.current = session
      setPhase('listening')
      // Some browsers default to short commands even when the device has
      // a dictation model. Prefer dictation for free-form ideas. Older local
      // engines don't distinguish the two and need just one pack check.
      const local = { langs: [lang], processLocally: true as const }
      let quality: Quality | undefined = 'quality' in session ? 'dictation' : undefined
      while (true) {
        const ready = await Engine.available(quality ? { ...local, quality } : local)
        if (current.current !== session) return
        if (document.hidden) return suspend()
        if (ready === 'available') break
        if (quality !== 'dictation' || !['unavailable', 'downloadable', 'downloading'].includes(ready))
          throw new Error()
        quality = 'command'
      }
      session.lang = lang
      if (quality) {
        session.quality = quality
        if (session.quality !== quality) throw new Error()
      }
      session.processLocally = true
      if (session.processLocally !== true) throw new Error()
      // Silence and missed words allow another explicit attempt. A blocked
      // recogniser or microphone should leave the other input routes open.
      function finish(next: 'missed' | 'unavailable') {
        if (current.current !== session) return
        release()
        setPhase(next)
      }
      session.onresult = (event) => {
        if (current.current !== session) return
        if (document.hidden) return suspend()
        const result = event.results[0]
        if (!result?.isFinal) return
        const transcript = result[0]?.transcript
        if (!transcript?.trim()) return finish('missed')
        suspend()
        setRaw(transcript)
        receive(transcript)
      }
      session.onerror = (event) => finish(event?.error === 'no-speech' ? 'missed' : 'unavailable')
      session.onnomatch = session.onend = () => finish('missed')
      session.start()
    } catch {
      // A late capability check for a cancelled session cannot stop a new one.
      if (current.current !== session) return
      release()
      setPhase('unavailable')
    }
  }
  return { listen, raw, clear, suspend, phase, available: !!engine()?.available }
}
