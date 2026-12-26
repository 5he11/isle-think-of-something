import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleHelp, Lightbulb, Octagon, Plus, SkipForward, X } from 'lucide-react'
import { categories, operators } from '../content/operators'
import type { Prompt } from '../content/prompts'
import { indexPrompts, type PromptObservation } from '../content/available'
import {
  type Game,
  type Genre,
  type Mode,
  type Pool,
  type Round,
  type Stage,
  newRound,
  updateRound,
} from '../domain/types'
import { transition } from '../domain/roundStateMachine'
import {
  addIdea,
  atBridge,
  bridgeFrame,
  childIdeas,
  currentStep,
  genres,
  pauseTiming,
  setCue,
} from './gameplay'
import { useSpeech } from './speech'
import { Topics, paths, genreIcons } from './Topics'
import { Finish } from './Finish'
import './child.css'

const familiarity = [
  ['Lots', 'familiar'],
  ['Some', 'somewhat_familiar'],
  ['Not much', 'unfamiliar'],
  ['Skip question', 'not_answered'],
] as const
const roles = [
  ['A child', 'child'],
  ['An observer', 'observer'],
  ['A character from a book', 'book'],
  ['My own view', 'self'],
] as const
const sources = {
  typing: 'My typing',
  scribe: 'Parent scribe',
  content: 'Grown-up’s idea',
  reminder: 'Grown-up’s reminder',
}
type Props = {
  game: Game
  resume?: Round | null
  onSave: (round: Round) => void
  reserveProbe?: (round: Round) => Promise<number | null>
  onCancelProbe?: (round: Round, action: 'stop' | 'skip') => void
  onHome: () => void
  onStop: () => void
  onFinish: (round: Round) => void
  status: string
}

export function ChildGame({
  game,
  resume,
  onHome,
  onStop,
  onSave,
  onFinish,
  status,
  reserveProbe,
  onCancelProbe,
}: Props) {
  const [round, setRound] = useState<Round | null>(() => {
    if (!resume) return null
    const r = structuredClone(resume)
    // Time away between devices isn't a known pause interval.
    if (r.timing.enabled) {
      pauseTiming(r, false)
      if (r.timing.first_idea_latency_ms === null) r.timing.first_idea_latency_valid = false
      if (r.timing.selection_started_at && r.selection.choice_latency_ms === null)
        r.selection.choice_latency_valid = false
    }
    return r
  })
  const [stageBefore, setStageBefore] = useState<Stage>('MODE_SELECT')
  const [mode, setMode] = useState<Mode>(round?.mode ?? 'idea_basket')
  const [genre, setGenre] = useState<Genre>(round?.genre ?? 'story')
  const [pool, setPool] = useState<Pool>(round?.training_or_probe ?? 'training')
  const [seen, setSeen] = useState<string[]>([])
  const [observations, remember] = useState<PromptObservation[]>([])
  const [checking, setChecking] = useState(false)
  const [notice, notify] = useState('')
  const reservation = useRef<Round | null>(null)
  const [preview, setPreview] = useState(0)
  const [help, setHelp] = useState(false)
  const [paused, setPaused] = useState(false)
  const [draft, setDraft] = useState('')
  const [source, setSource] = useState<keyof typeof sources>('typing')
  const [known, setKnown] = useState(round?.bridge?.known ?? '')
  const [name, setName] = useState(round?.bridge?.name ?? '')
  const [role, setRole] = useState(round?.bridge?.route ?? 'child')
  const [more, setMore] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const stage = round?.stage ?? stageBefore
  const generating = stage === 'GENERATION' || stage === 'GENERATION_CUE'
  const speech = useSpeech(generating && !paused, setDraft)
  const listening = speech.phase === 'listening'
  const canSkip = stage !== 'SKIPPED' && stage !== 'CHILD_COMPLETE'
  const ideas = round ? childIdeas(round) : []
  const askingBridge = round && atBridge(round)
  const step = round && !askingBridge ? currentStep(round) : 0
  const cue = round?.cue_history.at(-1)
  const GenreIcon = genreIcons[genre]
  const match = useMemo(
    () => indexPrompts(game.prompts, [...game.seen, ...seen], observations),
    [game.prompts, game.seen, seen, observations],
  )
  const [filter, setFilter] = useState('')
  const allTopics = match({ mode, genre, pool })
  const tags = Array.from(new Set(allTopics.flatMap((t) => t.tags))).sort()
  const topics = filter && tags.includes(filter) ? match({ mode, genre, pool, tag: filter }) : allTopics

  const label = paths.find((p) => p.mode === mode)?.name

  const stageName = paused ? 'pause' : generating ? 'collect' : stage
  useEffect(() => {
    heading.current?.focus()
    window.scrollTo?.(0, 0)
  }, [stageName])
  useEffect(() => {
    setHelp(false)
  }, [stageName])

  function commit(next: Round) {
    const saved = updateRound(next)
    setRound(saved)
    onSave(saved)
    if (saved.stage === 'CHILD_COMPLETE') onFinish(saved)
  }
  function edit(change: (r: Round) => void) {
    if (!round) return
    const r = structuredClone(round)
    change(r)
    commit(r)
  }
  function pause(next: boolean) {
    setPaused(next)
    if (round?.timing.enabled) edit((r) => pauseTiming(r, next))
  }
  useEffect(() => {
    function hide() {
      if (document.hidden && round && canSkip && !paused) pause(true)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  })
  function cancelReservation(action: 'stop' | 'skip') {
    const pending = reservation.current
    reservation.current = null
    if (pending) onCancelProbe?.(pending, action)
  }
  function leave(stop: boolean) {
    cancelReservation(stop ? 'stop' : 'skip')
    setChecking(false)
    notify('')
    if (round && (canSkip || (stop && stage === 'SKIPPED')))
      edit((r) => {
        pauseTiming(r, false)
        r.stage = transition(r.stage, stop ? 'stop' : 'skip')
        r.actions.push(stop ? 'stop' : 'skip')
        if (stop) {
          r.skips.round_stopped_early = true
          r.skips.stop_reason = 'child_choice'
        } else r.skips.prompt_skipped = true
      })
    if (stop) {
      onStop()
      return
    }
    setPaused(false)
    if (!round) setStageBefore('SKIPPED')
    else {
      const { prompt_id, prompt_version, topic_familiarity, perspective_used } = round
      remember((previous) => [
        ...previous,
        { prompt_id, prompt_version, topic_familiarity, perspective_used },
      ])
    }
  }
  function chooseMode(m: Mode) {
    setMode(m)
    setGenre('story')
    const next = transition(stage, 'chooseMode')
    setStageBefore(m === 'idea_basket' ? next : transition(next, 'chooseGenre'))
  }
  async function expose(prompt: Prompt) {
    const next = newRound({ ...game, seen: [...game.seen, ...seen] }, prompt, mode)
    next.stage = transition(stage, 'expose')
    // A second device may already have taken this topic since the harbour loaded.
    // Only reveal a reserved prompt after the Worker accepts its reservation.
    if (reserveProbe && pool === 'transfer_probe') {
      if (checking) return
      const previous = reservation.current
      const candidate = previous?.prompt_id === next.prompt_id && previous.mode === mode ? previous : next
      if (previous && candidate !== previous) cancelReservation('skip')
      reservation.current = candidate
      setChecking(true)
      notify('')
      try {
        const revision = await reserveProbe(candidate)
        if (reservation.current !== candidate) return
        reservation.current = null
        setSeen((current) => [...current, prompt.prompt_id])
        if (revision === null) {
          notify('This topic is already in use. You can choose another.')
          return
        }
        if (revision === 0) commit(candidate)
        else setRound({ ...candidate, revision })
      } catch {
        if (reservation.current === candidate)
          notify('We need a connection to open this topic. You can try again.')
      } finally {
        if (!reservation.current || reservation.current === candidate) setChecking(false)
      }
      return
    }
    setSeen((current) => [...current, prompt.prompt_id])
    commit(next)
  }
  function different() {
    setStageBefore(transition(stage, 'anotherPrompt'))
    setRound(null)
    speech.clear()
    setDraft('')
    setSource('typing')
    setKnown('')
    setName('')
    setRole('child')

    setMore(false)
    setPreview((i) => (i + 3 >= topics.length ? 0 : i + 3))
  }
  function begin(r: Round, withBridge: boolean) {
    r.stage = transition(r.stage, 'generate')
    if (withBridge) {
      r.bridge = {
        known,
        name: role === 'self' ? '' : name,
        route: role,
        provenance: 'child',
        child_ideas_before: childIdeas(r).length,
      }
      r.perspective_used =
        role === 'self' ? 'first_person' : role === 'observer' ? 'observer' : 'third_person_character'
      r.game_supplied_content.push({
        type: 'game_scaffold',
        text: bridgeFrame(r.bridge),
        counts_as_child_idea: false,
      })
      // The observation frame is the only initial question. No automatic
      // operator has been presented yet, so don't log one.
      return
    }
    r.bridge = null
    r.perspective_used = 'not_applicable'
    setKnown('')
    setName('')
    setRole('child')
    setMore(false)
    setCue(r, 0, r.initial_cue_level, false)
  }
  function answer(value: Round['topic_familiarity']) {
    edit((r) => {
      r.topic_familiarity = value
      if (mode !== 'idea_basket') r.stage = transition(r.stage, 'bridge')
      else begin(r, false)
    })
  }
  function hint(index: number) {
    setMore(false)
    edit((r) => {
      if (r.stage === 'GENERATION') r.stage = transition(r.stage, 'clue')
      setCue(r, index, 3, true)
    })
    if (!generating) setHelp(true)
    else
      requestAnimationFrame(() =>
        document.getElementById('play-clue')?.scrollIntoView?.({ block: 'nearest' }),
      )
  }
  function dismiss(skipped: boolean) {
    edit((r) => {
      if (skipped) r.skips.cue_skips++
      r.stage = transition(r.stage, 'dismissClue')
      if (!skipped && !atBridge(r)) setCue(r, step, r.initial_cue_level, false)
    })
  }
  function record() {
    if (!draft.trim()) return
    edit((r) => {
      if (speech.raw) {
        addIdea(r, speech.raw, 'on_device_speech', 'speech_recognition_raw')
        if (draft !== speech.raw) addIdea(r, draft, 'on_device_speech', 'parent_transcription_correction')
        addIdea(r, draft, 'on_device_speech', 'child')
        speech.clear()
      } else
        addIdea(
          r,
          draft,
          source === 'typing' ? 'child_typing' : 'parent_scribe_verbatim',
          source === 'content'
            ? 'adult_content_help'
            : source === 'reminder'
              ? 'adult_strategy_prompt'
              : 'child',
        )
      if (askingBridge && r.raw_ideas.at(-1)?.provenance === 'child') setCue(r, 1, r.initial_cue_level, false)
      if (r.stage === 'GENERATION_CUE') r.stage = transition(r.stage, 'dismissClue')
    })
    if (source === 'reminder' || source === 'content') setSource('typing')
    setDraft('')
    field.current?.focus()
  }
  function back() {
    cancelReservation('skip')
    notify('')
    setStageBefore('MODE_SELECT')
    setPool('training')
    setPreview(0)
    setFilter('')
    setRound(null)
  }
  const showingCue =
    stage === 'GENERATION_CUE' || (!askingBridge && cue?.automatic && (round?.initial_cue_level ?? 0) > 0)
  const titles: Partial<Record<Stage, string>> = {
    MODE_SELECT: 'How shall we explore?',
    GENRE_SELECT: 'What kind of ideas?',
    PROMPT_SELECT_OR_DRAW: 'Choose a topic',
    SKIPPED: 'A different path?',
    SELECTION: ideas.length ? 'Now you can pick any one.' : 'You can finish here.',
    OPTIONAL_STRETCH: 'A little stretch?',
    OPTIONAL_OFFLINE_CHECK: round?.paper_invited ? 'Quiet time' : 'Want to use these ideas on paper?',
    CHILD_COMPLETE: 'All done.',
  }
  const assistance = () => {
    if (paused) {
      setHelp(!help)
      return
    }
    if (
      round &&
      (generating || stage === 'FAMILIARITY_CHECK_OPTIONAL' || stage === 'CONTEXT_BRIDGE_OPTIONAL')
    )
      hint(step)
    else setHelp(!help)
  }
  return (
    <main className="play">
      <nav aria-label="Round controls" className="play-bar">
        <button className="play-stop" onClick={() => leave(true)}>
          <Octagon />
          Stop
        </button>
        {canSkip && (
          <button onClick={() => leave(false)}>
            <SkipForward />
            Skip
          </button>
        )}
        <button onClick={assistance}>
          <CircleHelp />
          Help
        </button>
        {round && canSkip && <button onClick={() => pause(!paused)}>{paused ? 'Resume' : 'Pause'}</button>}
      </nav>
      {help && (paused || !generating) && (
        <aside role="status" className="play-help">
          {paused
            ? 'Resume when you want to. Stopping is always allowed.'
            : round && ['FAMILIARITY_CHECK_OPTIONAL', 'CONTEXT_BRIDGE_OPTIONAL'].includes(stage)
              ? cue?.text
              : stage === 'SELECTION'
                ? 'Any idea is okay. You can also keep them all.'
                : stage === 'OPTIONAL_STRETCH'
                  ? 'One word is okay. You can leave this empty.'
                  : 'Choose a path you like. Stopping is always allowed.'}
          <button aria-label="Close help" onClick={() => setHelp(false)}>
            <X />
          </button>
        </aside>
      )}
      <section className={'card play-card' + (generating ? ' play-collect' : '')}>
        <h1 className="play-title" tabIndex={-1} ref={heading}>
          {paused ? 'Paused.' : (titles[stage] ?? label)}
        </h1>
        <div className="play-body" hidden={paused}>
          {!round && (notice || checking) && <p role="status">{checking ? 'Checking the topic…' : notice}</p>}
          {!round && !checking && (
            <Topics
              game={game}
              stage={stage}
              chooseMode={chooseMode}
              chooseGenre={(g) => {
                setGenre(g)
                setStageBefore(transition(stage, 'chooseGenre'))
              }}
              back={back}
              onHome={() => {
                cancelReservation('skip')
                onHome()
              }}
              genre={genre}
              label={label}
              pool={pool}
              setPool={setPool}
              topics={topics}
              filter={filter}
              setFilter={(value) => {
                setFilter(value)
                setPreview(0)
              }}
              tags={tags}
              preview={preview}
              setPreview={setPreview}
              expose={expose}
            />
          )}
          {stage === 'SKIPPED' && (
            <div className="row">
              <button className="primary" onClick={different}>
                A different topic
              </button>
              <button onClick={onHome}>Back to the harbour</button>
            </div>
          )}
          {round && canSkip && (
            <>
              <p className="play-prompt">
                <GenreIcon aria-label={genres[genre]} />
                {round.prompt_text}
              </p>
              {stage === 'FAMILIARITY_CHECK_OPTIONAL' && (
                <>
                  <h2>How much do you know about this topic?</h2>
                  <div className="row">
                    {familiarity.map(([name, value]) => (
                      <button key={name} onClick={() => answer(value)}>
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {stage === 'CONTEXT_BRIDGE_OPTIONAL' && (
                <>
                  <p>You do not have to pretend this happened to you.</p>
                  <label>
                    What do you know about this?
                    <input
                      value={known}
                      onChange={(e) => setKnown(e.target.value)}
                      spellCheck={false}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                    />
                  </label>
                  <h2>Let's make a character.</h2>
                  <div className="row">
                    {roles.map(([title, key]) => (
                      <button key={key} aria-pressed={role === key} onClick={() => setRole(key)}>
                        {title}
                      </button>
                    ))}
                  </div>
                  {role !== 'self' && (
                    <label>
                      What could we call them? (Optional)
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                      />
                    </label>
                  )}
                  <div className="row">
                    <button className="primary" onClick={() => edit((r) => begin(r, true))}>
                      {role === 'self' ? 'Use my own view' : 'Use this character'}
                    </button>
                    <button onClick={() => edit((r) => begin(r, false))}>Skip character</button>
                  </div>
                </>
              )}
              {generating && (
                <>
                  <p>First we collect ideas. We do not choose yet.</p>
                  {round.bridge && askingBridge && (
                    <div className="play-cue">
                      <p className="play-words">{bridgeFrame(round.bridge)}</p>
                      <button onClick={() => hint(1)}>Next clue</button>
                    </div>
                  )}
                  <div className="play-controls">
                    <button onClick={() => hint(step)}>
                      <Lightbulb />
                      Need a clue
                    </button>
                    {mode !== 'idea_basket' && (
                      <button
                        onClick={() =>
                          edit((r) => {
                            if (r.stage === 'GENERATION_CUE') r.stage = transition(r.stage, 'dismissClue')
                            r.stage = transition(r.stage, 'bridge')
                          })
                        }
                      >
                        Change character
                      </button>
                    )}
                    {genre === 'description' && (
                      <button onClick={() => edit((r) => r.actions.push('information_needed'))}>
                        I need information first
                      </button>
                    )}
                  </div>
                  {round.actions.at(-1) === 'information_needed' && (
                    <p role="status">You can pause here to find out more.</p>
                  )}
                  {showingCue && cue && (
                    <div className="play-cue" id="play-clue">
                      <p aria-live="polite">
                        {cue.cue_level === 1 && <GenreIcon aria-hidden />}
                        {cue.text}
                      </p>
                      <div className="row">
                        <button onClick={() => hint((step + 1) % operators[genre].steps.length)}>
                          Next clue
                        </button>
                        {stage === 'GENERATION_CUE' && (
                          <>
                            <button onClick={() => dismiss(false)}>Back to ideas</button>
                            <button onClick={() => dismiss(true)}>Skip clue</button>
                          </>
                        )}
                        {mode === 'change_lab' && pool === 'training' && step === 2 && (
                          <button aria-expanded={more} onClick={() => setMore(!more)}>
                            Kinds of change
                          </button>
                        )}
                      </div>
                      {more && mode === 'change_lab' && pool === 'training' && step === 2 && (
                        <div className="row">
                          {categories.map((category) => (
                            <button
                              key={category}
                              aria-pressed={round.strategy_taps.at(-1) === category}
                              onClick={() =>
                                edit((r) => {
                                  r.strategy_taps.push(category)
                                  r.actions.push('strategy_selected')
                                })
                              }
                            >
                              {category}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <form
                    className="play-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      record()
                    }}
                  >
                    <div className="row">
                      <label htmlFor="idea">One word is enough.</label>
                      <select
                        aria-label="Who is typing?"
                        disabled={!!speech.raw || listening}
                        value={source}
                        onChange={(event) => setSource(event.target.value as keyof typeof sources)}
                      >
                        {Object.entries(sources).map(([key, title]) => (
                          <option key={key} value={key}>
                            {title}
                          </option>
                        ))}
                      </select>
                      {speech.available && source === 'typing' && !speech.raw && speech.phase === 'idle' && (
                        <button
                          className="play-speak"
                          type="button"
                          disabled={!!draft}
                          onClick={speech.listen}
                        >
                          Speak on this device
                        </button>
                      )}
                    </div>
                    <textarea
                      readOnly={listening}
                      id="idea"
                      rows={2}
                      aria-label="Idea"
                      value={draft}
                      ref={field}
                      onChange={(event) => setDraft(event.target.value)}
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="none"
                      autoComplete="off"
                    />
                    {speech.available &&
                      source === 'typing' &&
                      (speech.raw || listening || speech.phase === 'unavailable') && (
                        <div className="row" role="status">
                          {speech.raw ? (
                            <>
                              <span>I heard “{speech.raw}”. A grown-up can correct the words above.</span>
                              <button
                                type="button"
                                onClick={() => {
                                  speech.clear()
                                  setDraft('')
                                }}
                              >
                                Clear these words
                              </button>
                            </>
                          ) : listening ? (
                            <button type="button" onClick={speech.clear}>
                              Cancel listening
                            </button>
                          ) : speech.phase === 'unavailable' ? (
                            <span>Try typing or ask a parent to write for you.</span>
                          ) : null}
                        </div>
                      )}
                    <div className="row">
                      <button type="submit" className="primary" disabled={!draft.trim()}>
                        <Plus />
                        {speech.raw
                          ? 'Confirm spoken words'
                          : source === 'scribe'
                            ? 'Confirm exact words'
                            : source === 'content' || source === 'reminder'
                              ? 'Record grown-up help'
                              : ideas.length
                                ? 'Add another idea'
                                : 'Add idea'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          edit((r) => {
                            r.stage = transition(r.stage, 'done')
                            if (r.timing.enabled) r.timing.selection_started_at = new Date().toISOString()
                          })
                        }
                      >
                        I'm done for now
                      </button>
                    </div>
                  </form>
                  <div className="play-basket" aria-live="polite" aria-relevant="additions">
                    {round.raw_ideas
                      .filter(
                        (i) =>
                          i.provenance !== 'speech_recognition_raw' &&
                          i.provenance !== 'parent_transcription_correction',
                      )
                      .map((i) => (
                        <p className="play-words" key={i.idea_id}>
                          {i.provenance === 'child' ? null : <strong>Grown-up · </strong>}
                          {i.text}
                        </p>
                      ))}
                  </div>
                </>
              )}
              {['SELECTION', 'OPTIONAL_STRETCH', 'OPTIONAL_OFFLINE_CHECK'].includes(stage) && (
                <Finish round={round} edit={edit} paper={game.settings.paper_enabled} />
              )}
            </>
          )}
        </div>
      </section>
      {round && <p role="status">{status}</p>}
    </main>
  )
}
