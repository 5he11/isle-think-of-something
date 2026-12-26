import { useEffect, useRef, useState } from 'react'

// Never use a general-purpose recogniser. Both the local pack check and the
// per-session local-only setting are mandatory. Do not install a language pack.
interface LocalSession {
  processLocally: boolean
  lang: string
  onend: (() => void) | null
  onerror: (() => void) | null
  onresult:
    ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  start(): void
  abort(): void
}
interface LocalEngine {
  new (): LocalSession
  available?(options: { langs: string[]; processLocally: true }): Promise<string>
}
function engine(): LocalEngine | undefined {
  const browser = window as Window & {
    SpeechRecognition?: LocalEngine
    webkitSpeechRecognition?: LocalEngine
  }
  const recogniser = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
  return recogniser?.available && recogniser.prototype && 'processLocally' in recogniser.prototype
    ? recogniser
    : undefined
}

export function useSpeech(active: boolean, receive: (text: string) => void) {
  const [phase, setPhase] = useState<'idle' | 'listening' | 'unavailable'>('idle')
  const [raw, setRaw] = useState('')
  const current = useRef<LocalSession | null>(null)
  function release() {
    const session = current.current
    current.current = null
    if (session) {
      session.onend = session.onerror = session.onresult = null
      try {
        session.abort()
      } catch {
        /* already closed */
      }
    }
  }
  function clear() {
    release()
    setRaw('')
    setPhase('idle')
  }
  useEffect(() => {
    if (!active) {
      release()
      setPhase('idle')
    }
    return release
  }, [active])
  async function listen() {
    const Engine = engine()
    if (!Engine?.available || !('processLocally' in Engine.prototype) || current.current) {
      setPhase('unavailable')
      return
    }
    const lang = 'en-GB'
    let session: LocalSession | null = null
    try {
      session = new Engine()
      current.current = session
      setPhase('listening')
      const ready = await Engine.available({ langs: [lang], processLocally: true })
      if (current.current !== session) return
      if (ready !== 'available') throw new Error()
      session.processLocally = true
      if (session.processLocally !== true) throw new Error()
      session.lang = lang
      session.onresult = (event) => {
        const result = event.results[0]
        if (current.current !== session || !result?.isFinal) return
        const transcript = result[0].transcript
        release()
        setPhase('idle')
        if (transcript.trim()) {
          setRaw(transcript)
          receive(transcript)
        }
      }
      session.onerror = () => {
        if (current.current !== session) return
        release()
        setPhase('unavailable')
      }
      session.onend = () => {
        if (current.current === session) clear()
      }
      session.start()
    } catch {
      // A late capability check for a cancelled session cannot stop a new one.
      if (current.current !== session) return
      release()
      setPhase('unavailable')
    }
  }
  return { listen, raw, clear, phase, available: !!engine()?.available }
}
