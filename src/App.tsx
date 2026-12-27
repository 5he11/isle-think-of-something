import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { LockKeyhole } from 'lucide-react'
import { childCopy } from './content/copy'
import { isParentPin, pinFormat } from './parentPin'
import { api, ApiError, loadFamily, lock, login, onParentRejection, SaveQueue } from './api'
import {
  defaultSettings,
  roundSchema,
  settingsSchema,
  type Round,
  type Family,
  type Game,
} from './domain/types'
import { Harbour, Decoration, Stop } from './Harbour'
import { ChildGame } from './child/ChildGame'
import type { AdventureState } from './adventure'
import { Unsaved } from './parent/Unsaved'
import { ParentToolsBoundary } from './parent/ParentToolsBoundary'
const Parent = lazy(() => import('./parent/Parent').then((m) => ({ default: m.Parent })))
type Page =
  'loading' | 'home' | 'gate' | 'setup' | 'parent' | 'play' | 'stopped' | 'finish' | 'decorate' | 'offline'

// This random ID groups rounds in an open tab. No device identifier or time data.
const freshSession = () => ({
  id: crypto.randomUUID() as string,
  opened: false,
  started: false,
  returned: false,
  afterReveal: false,
})
export function App() {
  const [page, show] = useState<Page>('loading')
  const pageRef = useRef<Page>('loading')
  const request = useRef(0)
  const navigate = (to: Page) => {
    pageRef.current = to
    show(to)
  }
  const [game, setGame] = useState<Game | null>(null)
  const [family, setFamily] = useState<Family>()
  const [resume, setResume] = useState<Round>()
  const [status, setStatus] = useState('')
  const [failure, warn] = useState('')
  const [decoration, choose] = useState('')
  const decorationVisit = useRef(0)
  function openDecoration(pool: string) {
    decorationVisit.current++
    choose(pool)
    navigate('decorate')
  }
  const [problem, report] = useState('')
  const pinField = useRef<HTMLInputElement>(null)
  const renewalLink = useRef<HTMLAnchorElement>(null)
  const [pinError, setPinError] = useState(false)
  const [renewSignIn, setRenewSignIn] = useState(false)
  const [pending, setPending] = useState(false)
  const [checkSetup, setCheckSetup] = useState(false)
  // Matches the adult session lifetime in worker/access.ts. Child play has no time limit.
  const [adultUntil, setAdultUntil] = useState(0)
  function relock(renew: boolean) {
    if (!['parent', 'setup'].includes(pageRef.current)) return
    setAdultUntil(0)
    lock()
    setFamily(undefined)
    setPinError(false)
    setRenewSignIn(renew)
    report(
      renew
        ? 'Parent Mode has locked. Renew family sign-in and enter your PIN.'
        : 'Parent Mode has locked. Enter your PIN to reopen it.',
    )
    navigate('gate')
  }
  useEffect(() => {
    // History can restore a live document without contacting Access or the
    // Worker. Remove private previews before freezing and check again on Back.
    const protectHistory = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      if (pageRef.current === 'gate') {
        // Invalidate a pending unlock, even if its response arrives on resume.
        request.current++
        pinField.current?.form?.reset()
        lock()
      } else if (pageRef.current === 'parent' || pageRef.current === 'setup') {
        flushSync(() => relock(false))
      }
    }
    window.addEventListener('pagehide', protectHistory)
    window.addEventListener('pageshow', protectHistory)
    return () => {
      window.removeEventListener('pagehide', protectHistory)
      window.removeEventListener('pageshow', protectHistory)
    }
  }, [])
  useEffect(() => {
    if (!adultUntil) return
    let timeout: number
    const expire = () => {
      window.clearTimeout(timeout)
      if (Date.now() < adultUntil) {
        timeout = window.setTimeout(expire, adultUntil - Date.now())
        return
      }
      relock(false)
    }
    const unsubscribe = onParentRejection(relock)
    expire()
    document.addEventListener('visibilitychange', expire)
    window.addEventListener('pageshow', expire)
    return () => {
      unsubscribe()
      window.removeEventListener('pageshow', expire)
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [adultUntil])
  const completed = useRef<Round | null>(null)
  const [badge, setBadge] = useState(false)
  const session = useRef<ReturnType<typeof freshSession> | null>(null)
  const claims = useRef(new Map<string, Promise<unknown>>())
  function saveRound(round: Round) {
    // The loaded checkpoint is no longer current, even while the replacement
    // is offline. Never offer a second branch of a stopped or skipped round.
    if (game?.resume) setGame((g) => (g ? { ...g, resume: null } : g))
    const current = session.current
    if (!current || round.revision !== 0) return queue.enqueue(round, game?.restore_id)
    const record = structuredClone(round)
    record.reward_context.session = {
      id: current.id,
      opened_island: current.opened,
      new_round_from_harbour: current.returned,
      followed_reveal: current.afterReveal,
      visible: !!game?.adventure,
      notifications: !!game?.settings.reward_notifications_enabled,
    }
    current.started = true
    current.afterReveal = false
    current.returned = false
    queue.enqueue(record, game?.restore_id)
  }
  const [queue] = useState(
    () =>
      new SaveQueue(
        (state, error) => {
          setStatus(
            state === 'confirmed'
              ? childCopy.save.confirmed
              : state === 'pending'
                ? childCopy.save.pending
                : childCopy.save.offline,
          )
          warn(
            state === 'error'
              ? error instanceof ApiError
                ? error.message
                : 'Check the connection and retry.'
              : '',
          )
        },
        (round, receipt, restore_id) => {
          setGame((g) =>
            g && g.profile_id === round.profile_id && g.restore_id === restore_id
              ? {
                  ...g,
                  adventure: receipt.adventure,
                  seen: g.seen.includes(round.prompt_id) ? g.seen : [...g.seen, round.prompt_id],
                }
              : g,
          )
          if (
            round.stage === 'CHILD_COMPLETE' &&
            pageRef.current === 'finish' &&
            round.round_id === completed.current?.round_id
          ) {
            setBadge(!!receipt.badge)
            if (!receipt.offer) return
            void api<{ ok: boolean }>('/api/reveal', {
              restore_id,
              pool: receipt.offer,
              round_id: round.round_id,
            })
              .then((result) => {
                if (
                  result.ok &&
                  pageRef.current === 'finish' &&
                  round.round_id === completed.current?.round_id
                ) {
                  if (session.current) session.current.afterReveal = true
                  openDecoration(receipt.offer!)
                }
              })
              .catch(() => {
                /* An unseen choice remains available in the harbour. */
              })
          }
        },
      ),
  )
  async function load() {
    const seq = ++request.current
    // An in-flight save may finish during this read. In that case the
    // response can still contain the checkpoint from before the exit.
    const pendingAtLoad = queue.unsaved
    try {
      const g = await api<Game | null>('/api/game')
      if (request.current !== seq) return
      if (g) {
        settingsSchema.parse(g.settings)
        if (g.resume) roundSchema.parse(g.resume)
      }
      queue.resetSavedRevisions()
      setGame(g && pendingAtLoad ? { ...g, resume: null } : g)
      setCheckSetup(false)
      navigate('home')
    } catch {
      if (request.current === seq) navigate('offline')
    }
  }
  useEffect(() => {
    void load()
    const retry = () => queue.retry()
    function leave(e: BeforeUnloadEvent) {
      if (queue.unsaved) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('online', retry)
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('online', retry)
      window.removeEventListener('beforeunload', leave)
    }
  }, [queue])
  useEffect(() => {
    window.scrollTo(0, 0)
    if (page === 'gate' && renewalLink.current) return
    document.querySelector<HTMLElement>('main h1')?.setAttribute('tabindex', '-1')
    document.querySelector<HTMLElement>('main h1')?.focus()
  }, [page])
  useEffect(() => {
    if (page === 'gate' && renewSignIn) renewalLink.current?.focus()
  }, [page, renewSignIn])
  function home() {
    setBadge(false)
    completed.current = null
    setResume(undefined)
    report('')
    navigate('home')
  }
  function stop() {
    // A slow initial load or offline retry cannot dismiss the stopped screen.
    request.current++
    session.current = null
    setBadge(false)
    if (completed.current) {
      const r = structuredClone(completed.current)
      r.stage = 'STOPPED'
      r.actions.push('stop')
      r.skips.stop_reason = 'child_choice'
      r.skips.round_stopped_early = true
      queue.enqueue(r, game?.restore_id)
    }
    completed.current = null
    navigate('stopped')
  }
  function exit() {
    session.current = null
    lock()
    setAdultUntil(0)
    setFamily(undefined)
    setGame(null)
    report('')
    if (!queue.unsaved) setStatus('')
    navigate('loading')
    void load()
  }
  async function reload() {
    // A late pre-restore history read must not replace the newer review.
    const attempt = ++request.current
    const f = await loadFamily()
    if (request.current === attempt && pageRef.current === 'parent') setFamily(f)
  }
  async function unlock(pin: string) {
    // Cancel can be followed by another visit to the same form before either
    // response arrives. Only the original, still-open form may use this login.
    const attempt = ++request.current
    const current = () => request.current === attempt && pageRef.current === 'gate'
    setPending(true)
    report('')
    setPinError(false)
    setRenewSignIn(false)
    let accepted = false
    try {
      const until = await login(pin)
      accepted = true
      if (!current()) {
        lock()
        return
      }
      if (!game) {
        setAdultUntil(until)
        navigate('setup')
        return
      }
      const f = await loadFamily()
      if (!current()) return
      if (Date.now() >= until) throw new ApiError(401, 'Please renew family sign-in.')
      setAdultUntil(until)
      setFamily(f)
      navigate('parent')
    } catch (e) {
      lock()
      if (!current()) return
      const refused = e instanceof ApiError && e.status === 403
      setRenewSignIn(e instanceof ApiError && e.status === 401)
      setPinError(refused && !accepted)
      if (refused) pinField.current?.focus()
      report(e instanceof ApiError ? e.message : 'Check your family connection.')
    } finally {
      setPending(false)
    }
  }
  async function setup() {
    report('')
    setPending(true)
    try {
      // A dropped response does not tell us whether the profile was created.
      // Check first and require fresh consent if the write never arrived.
      if (checkSetup) {
        const saved = await api<Game | null>('/api/game')
        if (pageRef.current !== 'setup') return
        if (!saved) {
          setCheckSetup(false)
          report('No island was saved. You can try setup again.')
          return
        }
      } else {
        setCheckSetup(true)
        await api('/api/parent/setup', { consent: true, settings: defaultSettings })
        if (pageRef.current !== 'setup') return
      }
      const f = await loadFamily()
      if (pageRef.current === 'setup') {
        setCheckSetup(false)
        // The cloud profile now exists, even if the parent's session expires before returning home.
        setGame({
          profile_id: f.profile_id,
          settings: defaultSettings,
          seen: [],
          prompts: [],
          support: {},
          adventure: null,
          resume: null,
        })
        setFamily(f)
        navigate('parent')
      }
    } catch (err) {
      if (pageRef.current !== 'setup') return
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        lock()
        setAdultUntil(0)
        setRenewSignIn(err.status === 401)
        navigate('gate')
      }
      report(err instanceof ApiError ? err.message : 'Check your connection, then check setup.')
    } finally {
      setPending(false)
    }
  }
  const gate = () => {
    report('')
    setPinError(false)
    setRenewSignIn(false)
    navigate('gate')
  }
  const saveNotice = failure && (
    <aside className="notice centre stack" role="alert">
      <strong>{childCopy.interface.stayOpen}</strong>
      <details>
        <summary>{childCopy.interface.saveHelp}</summary>
        <p>
          {failure} Reloading or closing can lose unsaved changes. For conflicting copies, return to the
          harbour and open Parent Mode to review both.
        </p>
        <a href="/" target="_blank" rel="noreferrer">
          Renew family sign-in separately
        </a>
      </details>
      <button onClick={() => queue.retry()}>{childCopy.interface.retrySave}</button>
    </aside>
  )
  return (
    <div className={game?.settings.reduced_motion ? 'still' : ''}>
      {(page === 'loading' || page === 'offline') && (
        <main className="centre stack connection">
          <div className="row top">
            <Stop stop={stop} />
          </div>
          <section className="card stack">
            <h1>{page === 'loading' ? childCopy.interface.opening : childCopy.interface.connection}</h1>
            {page === 'offline' && (
              <>
                <p>{childCopy.interface.grownUp}</p>
                <a href="/" target="_blank" rel="noreferrer">
                  {childCopy.interface.signIn}
                </a>
                <button onClick={() => void load()}>{childCopy.interface.retry}</button>
              </>
            )}
          </section>
          {saveNotice}
        </main>
      )}
      {page === 'home' && (
        <Harbour
          saveNotice={saveNotice}
          game={game}
          gate={gate}
          onExplore={() => {
            session.current ??= freshSession()
            session.current.opened = true
          }}
          stop={stop}
          choose={openDecoration}
          start={(resume) => {
            session.current ??= freshSession()
            session.current.returned = !resume && session.current.started
            if (resume) session.current.started = true
            if (!queue.unsaved) setStatus('')
            setResume(resume ? (game?.resume ?? undefined) : undefined)
            navigate('play')
          }}
        />
      )}
      {page === 'gate' && (
        <main className="centre card stack">
          <LockKeyhole size={36} aria-hidden />
          <h1>Parent Mode</h1>
          <p id="parent-pin-hint">
            Enter the PIN or passphrase you set for this game. The email code only opens the family site.
          </p>
          {renewSignIn && (
            <a ref={renewalLink} href="/" target="_blank" rel="noreferrer">
              Open family sign-in separately
            </a>
          )}
          <form
            className="stack"
            noValidate
            method="post"
            onSubmit={(e) => {
              e.preventDefault()
              if (pending) return
              const pin = pinField.current?.value
              if (!isParentPin(pin)) {
                setPinError(true)
                report(
                  'Enter ' + pinFormat + ' for the Parent PIN. Use at least one letter, number or symbol.',
                )
                pinField.current?.focus()
                pinField.current?.select()
                return
              }
              e.currentTarget.reset()
              void unlock(pin)
            }}
          >
            <label>
              Parent PIN
              <input
                ref={pinField}
                type="password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-describedby="parent-pin-hint parent-pin-format parent-pin-message"
                aria-invalid={pinError}
                readOnly={pending}
                onInput={() => {
                  if (!pinError) return
                  setPinError(false)
                  report('')
                }}
                autoComplete="off"
                required
              />
            </label>
            <small id="parent-pin-format">
              Use {pinFormat}. Match capital letters, spaces and symbols exactly.
            </small>
            <p id="parent-pin-message" role="alert">
              {problem}
            </p>
            <div className="row">
              <button className="primary" disabled={pending}>
                Unlock
              </button>
              <button
                type="button"
                onClick={() => {
                  request.current++
                  lock()
                  home()
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </main>
      )}
      {page === 'setup' && (
        <main className="centre card stack">
          <h1>Set up your private island</h1>
          <p>
            Confirmed actions, exact words, topics, choices and parent notes go to your private Cloudflare
            database. A connection is needed to sign in, review history and save. Closing before
            confirmation can lose unsaved work.
          </p>
          <p>
            Use a nickname and leave out contact details. There are no adverts, third-party analytics,
            automatic AI submissions or audio recordings. Timing starts off. Only a parent can export or
            delete records.
          </p>
          <p>
            Review the topics before opening the game to a child. You can also restore a family file in
            Family data after setup.
          </p>
          <button className="primary" disabled={pending} onClick={setup}>
            {pending ? 'Checking setup…' : checkSetup ? 'Check setup' : 'I agree to private cloud saves'}
          </button>
          <button disabled={pending} onClick={exit}>
            Cancel
          </button>
          <p role="alert">{problem}</p>
        </main>
      )}
      {page === 'parent' && family && (
        <>
          {queue.unsaved && (
            <Unsaved
              failure={failure}
              rounds={queue.pendingRounds()}
              saved={family.rounds}
              discard={() => {
                if (queue.discard()) {
                  warn('')
                  exit()
                }
              }}
            />
          )}
          <ParentToolsBoundary pending={queue.unsaved} exit={exit}>
            <Suspense fallback={<p role="status">Opening Parent Mode…</p>}>
              <Parent family={family} reload={reload} exit={exit} />
            </Suspense>
          </ParentToolsBoundary>
        </>
      )}
      {page === 'play' && game && (
        <ChildGame
          saveNotice={saveNotice}
          game={game}
          resume={resume}
          status={status}
          onHome={home}
          reserveProbe={async (round) => {
            if (queue.unsaved) void queue.flush()
            if (queue.unsaved) throw new Error('Pending saves')
            const claim = api('/api/probe', {
              restore_id: game.restore_id,
              round: roundSchema.parse(round),
              cancel: false,
            })
            claims.current.set(round.round_id, claim)
            try {
              await claim
              return 0
            } catch (e) {
              if (!(e instanceof ApiError) || e.status !== 409) throw e
              const current = await api<Game | null>('/api/game')
              if (
                !current ||
                current.profile_id !== round.profile_id ||
                current.restore_id !== game.restore_id ||
                !current.seen.includes(round.prompt_id)
              )
                throw e
              setGame((g) =>
                g && g.profile_id === current.profile_id && g.restore_id === current.restore_id
                  ? { ...g, seen: current.seen }
                  : g,
              )
              return null
            } finally {
              claims.current.delete(round.round_id)
            }
          }}
          onCancelProbe={(round) => {
            const release = () =>
              api('/api/probe', { restore_id: game.restore_id, round, cancel: true }).catch(() => undefined)
            // The request must settle first. Never block Stop on a network response.
            void Promise.resolve(claims.current.get(round.round_id)).then(release, release)
          }}
          onSave={saveRound}
          onStop={stop}
          onFinish={(r) => {
            completed.current = r
            navigate('finish')
          }}
        />
      )}
      {page === 'stopped' && (
        <main className="centre card stack centred">
          <h1>{childCopy.interface.stopped}</h1>
          <p role="status">{status}</p>
          <button
            onClick={() => {
              if (game) home()
              else {
                navigate('loading')
                void load()
              }
            }}
          >
            {game?.adventure ? childCopy.interface.island : childCopy.actions.harbour}
          </button>
        </main>
      )}
      {page === 'finish' && (
        <main className="centre stack">
          <div className="row top">
            <button onClick={home}>{childCopy.actions.skip}</button>
            <Stop stop={stop} />
          </div>
          <section className="card stack centred">
            <h1>{childCopy.interface.finish}</h1>
            {badge && <p>{childCopy.decoration.badge}</p>}
            <p role="status">{status}</p>
            <button onClick={home}>{childCopy.actions.harbour}</button>
            <details>
              <summary>{childCopy.actions.help}</summary>
              {childCopy.help.paper}
            </details>
          </section>
          {saveNotice}
        </main>
      )}
      {page === 'decorate' && (
        <Decoration
          saveNotice={saveNotice}
          pool={decoration}
          firstShow={!!completed.current}
          badge={badge}
          stop={stop}
          home={(exit) => {
            if (completed.current) {
              const round_id = completed.current.round_id
              void api('/api/decorate', {
                restore_id: game?.restore_id,
                item: null,
                pool: decoration,
                exit,
                round_id,
              }).catch(() => {
                // The choice remains available. No exit observation is inferred if delivery fails.
              })
            }
            home()
          }}
          apply={async (item) => {
            const visit = decorationVisit.current
            const state = await api<AdventureState>('/api/decorate', {
              restore_id: game?.restore_id,
              pool: decoration,
              item,
            })
            // Stop and Skip can both lead back to the same pool. A late reply
            // must not close the new menu or overwrite a newer island snapshot.
            if (decorationVisit.current !== visit) return
            setGame((g) => (g && g.adventure === game?.adventure ? { ...g, adventure: state } : g))
            if (pageRef.current === 'decorate') home()
          }}
        />
      )}
      {['gate', 'setup', 'parent', 'stopped'].includes(page) && saveNotice}
    </div>
  )
}
