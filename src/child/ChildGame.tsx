import { childCopy as copy, speechConfirmation, checkpointStatus } from '../content/copy'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  currentClue,
  genres,
  pauseTiming,
  setCue,
} from './gameplay'
import { useSpeech } from './speech'
import { Topics, paths, genreIcons } from './Topics'
import { Finish } from './Finish'
import { useRoundControls } from './focus'
import './child.css'

const { sources } = copy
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
  saveNotice?: React.ReactNode
}

export function ChildGame({
  game,
  resume,
  onHome,
  onStop,
  onSave,
  onFinish,
  status,
  saveNotice,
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
  const [extra, setExtra] = useState('')
  const [source, setSource] = useState<keyof typeof sources>('typing')
  const [known, setKnown] = useState(round?.bridge?.known ?? '')
  const [name, setName] = useState(round?.bridge?.name ?? '')
  const [role, setRole] = useState(round?.bridge?.route ?? 'child')
  const [more, setMore] = useState(false)
  const controls = useRoundControls()
  const heading = useRef<HTMLHeadingElement>(null)
  const helpButton = useRef<HTMLButtonElement>(null)
  const hintText = useRef<HTMLHeadingElement>(null)
  const helpMessage = useRef<HTMLHeadingElement>(null)
  const focusInstruction = useRef(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const stage = round?.stage ?? stageBefore
  const generating = stage === 'GENERATION' || stage === 'GENERATION_CUE'
  // Editing alone cannot tell us who corrected a transcript. A parent's
  // confirmation applies only to the exact draft they reviewed.
  const [parentCorrected, setParentCorrected] = useState(false)
  function changeDraft(words: string) {
    setParentCorrected(false)
    setDraft(words)
  }
  const speech = useSpeech(generating && !paused, changeDraft)
  const listening = speech.phase === 'listening'
  const speechRoute = speech.available && source === 'typing'
  const speechFinished = !!speech.raw || speech.phase === 'unavailable'
  useLayoutEffect(() => {
    // Removing a focused speech button leaves focus on the page body.
    // Respect a child who already moved to another control while listening.
    if (speechFinished && document.activeElement === document.body) field.current?.focus()
  }, [speechFinished])
  const canSkip = stage !== 'SKIPPED' && stage !== 'CHILD_COMPLETE'
  const ideas = round ? childIdeas(round) : []
  const askingBridge = round && atBridge(round)
  const step = round && !askingBridge ? currentStep(round) : 0
  const cue = round?.cue_history.at(-1)
  const firstClue = cue?.requested_by_child && round?.assistance.child_requested_hint_count === 1
  const hasDraft =
    (generating && !!(draft || speech.raw)) ||
    (stage === 'OPTIONAL_STRETCH' && !!extra) ||
    (stage === 'CONTEXT_BRIDGE_OPTIONAL' &&
      ((!!known && known !== round?.bridge?.known) ||
        (role !== 'self' && !!name && name !== round?.bridge?.name)))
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

  const helpPanel = paused || !generating
  const beforeWriting = stage === 'FAMILIARITY_CHECK_OPTIONAL' || stage === 'CONTEXT_BRIDGE_OPTIONAL'
  const firstHelp = beforeWriting && !paused && firstClue
  const stageName = paused
    ? 'pause'
    : checking
      ? 'checking'
      : generating
        ? 'collect'
        : stage === 'OPTIONAL_OFFLINE_CHECK' && round?.paper_invited
          ? 'quiet'
          : stage
  const description = paused
    ? undefined
    : stage === 'FAMILIARITY_CHECK_OPTIONAL'
      ? 'play-prompt play-familiarity'
      : generating || stage === 'CONTEXT_BRIDGE_OPTIONAL'
        ? 'play-prompt'
        : !round && (notice || checking)
          ? 'play-topic-status'
          : undefined
  useLayoutEffect(() => {
    if (!focusInstruction.current) return
    focusInstruction.current = false
    const instruction = helpPanel ? helpMessage : hintText
    instruction.current?.focus()
  })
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
    if (next) speech.suspend()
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
    speech.suspend()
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
          notify(copy.topics.inUse)
          return
        }
        if (revision === 0) commit(candidate)
        else setRound({ ...candidate, revision })
      } catch {
        if (reservation.current === candidate) notify(copy.topics.offline)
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
    changeDraft('')
    setExtra('')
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
    focusInstruction.current = true
    setMore(false)
    edit((r) => {
      if (r.stage === 'GENERATION') r.stage = transition(r.stage, 'clue')
      setCue(r, index, 3, true)
    })
    if (!generating) setHelp(true)
  }
  function dismiss(skipped: boolean) {
    edit((r) => {
      if (skipped) r.skips.cue_skips++
      r.stage = transition(r.stage, 'dismissClue')
      if (!skipped && !atBridge(r)) setCue(r, step, r.initial_cue_level, false)
    })
    field.current?.focus()
  }
  function record() {
    if (!draft.trim()) return
    edit((r) => {
      if (speech.raw) {
        addIdea(r, speech.raw, 'on_device_speech', 'speech_recognition_raw')
        if (draft !== speech.raw && parentCorrected)
          addIdea(r, draft, 'on_device_speech', 'parent_transcription_correction')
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
      if (askingBridge && r.raw_ideas.at(-1)?.provenance === 'child')
        setCue(r, 1, r.initial_cue_level, false)
      if (r.stage === 'GENERATION_CUE') r.stage = transition(r.stage, 'dismissClue')
    })
    if (source === 'reminder' || source === 'content') setSource('typing')
    changeDraft('')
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
    MODE_SELECT: copy.stage.mode,
    GENRE_SELECT: copy.stage.genre,
    PROMPT_SELECT_OR_DRAW: copy.stage.topic,
    SKIPPED: copy.stage.skipped,
    SELECTION: ideas.length ? copy.stage.selection : copy.stage.empty,
    OPTIONAL_STRETCH: copy.stage.stretch,
    OPTIONAL_OFFLINE_CHECK: round?.paper_invited ? copy.stage.quiet : copy.stage.paper,
    CHILD_COMPLETE: copy.stage.complete,
  }
  function helpText() {
    if (paused) return copy.help.paused
    if (round && beforeWriting) return currentClue(round)
    if (stage === 'SELECTION') return ideas.length ? copy.help.selection : copy.help.empty
    if (stage === 'OPTIONAL_STRETCH') return copy.help.stretch
    if (stage === 'OPTIONAL_OFFLINE_CHECK') return copy.help.paper
    return copy.help.path
  }
  function closeHelp() {
    setHelp(false)
    helpButton.current?.focus()
  }
  function assistance() {
    if (helpPanel && help) return closeHelp()
    if (!paused && round && (generating || beforeWriting)) return hint(step)
    focusInstruction.current = true
    setHelp(true)
  }
  return (
    <main className="play">
      <nav ref={controls} aria-label={copy.stage.controls} className="play-bar">
        <button className="play-stop" onClick={() => leave(true)}>
          <Octagon />
          {copy.actions.stop}
        </button>
        {canSkip && (
          <button onClick={() => leave(false)}>
            <SkipForward />
            {copy.actions.skip}
          </button>
        )}
        <button
          ref={helpButton}
          onClick={assistance}
          aria-expanded={helpPanel ? help : undefined}
          aria-controls={helpPanel && help ? 'play-help' : undefined}
        >
          <CircleHelp />
          {copy.actions.help}
        </button>
        {round && canSkip && (
          <button onClick={() => pause(!paused)}>
            {paused ? copy.actions.resume : copy.actions.pause}
          </button>
        )}
      </nav>
      {help && helpPanel && (
        <aside
          id="play-help"
          aria-label={copy.actions.help}
          className="play-help"
          onKeyDown={(event) => {
            if (event.key === 'Escape') closeHelp()
          }}
        >
          <h2 ref={helpMessage} tabIndex={-1} aria-describedby={firstHelp ? 'play-first-help' : undefined}>
            {helpText()}
          </h2>
          {firstHelp && <p id="play-first-help">{copy.help.firstClue}</p>}
          <button aria-label={copy.help.close} onClick={closeHelp}>
            <X />
          </button>
        </aside>
      )}
      <section className={'card play-card' + (generating ? ' play-collect' : '')}>
        <h1 className="play-title" tabIndex={-1} ref={heading} aria-describedby={description}>
          {paused ? copy.stage.paused : (titles[stage] ?? label)}
        </h1>
        <div className="play-body" hidden={paused}>
          {!round && (notice || checking) && (
            <p id="play-topic-status" role="status">
              {checking ? copy.topics.checking : notice}
            </p>
          )}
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
                {copy.actions.different}
              </button>
              <button onClick={onHome}>{copy.actions.harbour}</button>
            </div>
          )}
          {round && canSkip && (
            <>
              <p className="play-prompt" id="play-prompt">
                <GenreIcon role="img" aria-label={genres[genre]} />
                {round.prompt_text}
              </p>
              {stage === 'FAMILIARITY_CHECK_OPTIONAL' && (
                <>
                  <h2 id="play-familiarity">{copy.familiarity.question}</h2>
                  <div className="row">
                    {copy.familiarity.choices.map(([name, value]) => (
                      <button key={name} onClick={() => answer(value)}>
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {stage === 'CONTEXT_BRIDGE_OPTIONAL' && (
                <>
                  <p>{copy.bridge.optional}</p>
                  <label>
                    {copy.bridge.known}
                    <input
                      value={known}
                      onChange={(e) => setKnown(e.target.value)}
                      spellCheck={false}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                    />
                  </label>
                  <h2>{copy.bridge.character}</h2>
                  <div className="row">
                    {copy.bridge.roles.map(([title, key]) => (
                      <button key={key} aria-pressed={role === key} onClick={() => setRole(key)}>
                        {title}
                      </button>
                    ))}
                  </div>
                  {role !== 'self' && (
                    <label>
                      {copy.bridge.name}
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
                      {role === 'self' ? copy.bridge.self : copy.bridge.use}
                    </button>
                    <button onClick={() => edit((r) => begin(r, false))}>{copy.bridge.skip}</button>
                  </div>
                </>
              )}
              {generating && (
                <>
                  <p>{copy.collect.intro}</p>
                  {round.bridge && askingBridge && (
                    <div className="play-cue">
                      <p className="play-words">{bridgeFrame(round.bridge)}</p>
                      <button onClick={() => hint(1)}>{copy.collect.next}</button>
                    </div>
                  )}
                  <div className="play-controls">
                    <button onClick={() => hint(step)}>
                      <Lightbulb />
                      {copy.collect.clue}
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
                        {copy.bridge.change}
                      </button>
                    )}
                    {genre === 'description' && (
                      <button onClick={() => edit((r) => r.actions.push('information_needed'))}>
                        {copy.collect.information}
                      </button>
                    )}
                  </div>
                  {round.actions.at(-1) === 'information_needed' && (
                    <p role="status">{copy.collect.pause}</p>
                  )}
                  {showingCue && cue && (
                    <div className="play-cue" id="play-clue">
                      <h2
                        ref={hintText}
                        tabIndex={-1}
                        aria-describedby={firstClue ? 'play-first-clue' : undefined}
                      >
                        {cue.cue_level === 1 && <GenreIcon aria-hidden />}
                        {currentClue(round)}
                      </h2>
                      {firstClue && <p id="play-first-clue">{copy.help.firstClue}</p>}
                      <div className="row">
                        <button onClick={() => hint((step + 1) % operators[genre].steps.length)}>
                          {copy.collect.next}
                        </button>
                        {stage === 'GENERATION_CUE' && (
                          <>
                            <button onClick={() => dismiss(false)}>{copy.collect.back}</button>
                            <button onClick={() => dismiss(true)}>{copy.collect.skip}</button>
                          </>
                        )}
                        {mode === 'change_lab' && pool === 'training' && step === 2 && (
                          <button aria-expanded={more} onClick={() => setMore(!more)}>
                            {copy.collect.change}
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
                      <span id="play-idea-hint">{copy.collect.enough}</span>
                      <select
                        aria-label={copy.collect.source}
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
                      {speechRoute && !speechFinished && (
                        <button
                          className="play-speak"
                          type="button"
                          disabled={!!draft}
                          onClick={listening ? speech.clear : speech.listen}
                        >
                          {listening ? copy.speech.cancel : copy.speech.speak}
                        </button>
                      )}
                    </div>
                    <textarea
                      readOnly={listening}
                      id="idea"
                      rows={2}
                      aria-label={copy.collect.idea}
                      aria-describedby="play-idea-hint"
                      value={draft}
                      ref={field}
                      onChange={(event) => {
                        if (speech.phase === 'missed') speech.clear()
                        changeDraft(event.target.value)
                      }}
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="none"
                      autoComplete="off"
                    />
                    {speechRoute && (speechFinished || speech.phase === 'missed') && (
                      <div className="row" role="status">
                        {speech.raw ? (
                          <>
                            <span>{speechConfirmation(speech.raw)}</span>
                            {draft.trim() && draft !== speech.raw && (
                              <label className="row">
                                <input
                                  type="checkbox"
                                  style={{ width: 26 }}
                                  checked={parentCorrected}
                                  onChange={(event) => setParentCorrected(event.target.checked)}
                                />
                                {copy.speech.parentCorrection}
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                speech.clear()
                                changeDraft('')
                                field.current?.focus()
                              }}
                            >
                              {copy.speech.clear}
                            </button>
                          </>
                        ) : (
                          <span>
                            {speech.phase === 'missed' ? copy.speech.missed : copy.speech.fallback}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="row">
                      <button type="submit" className="primary" disabled={!draft.trim()}>
                        <Plus />
                        {speech.raw
                          ? copy.speech.confirm
                          : source === 'scribe'
                            ? copy.collect.exact
                            : source === 'content' || source === 'reminder'
                              ? copy.collect.help
                              : ideas.length
                                ? copy.collect.another
                                : copy.collect.add}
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
                        {copy.collect.done}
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
                          {i.provenance === 'child' ? null : <strong>{copy.collect.adult}</strong>}
                          {i.text}
                        </p>
                      ))}
                  </div>
                </>
              )}
              {['SELECTION', 'OPTIONAL_STRETCH', 'OPTIONAL_OFFLINE_CHECK'].includes(stage) && (
                <Finish
                  round={round}
                  edit={edit}
                  paper={game.settings.paper_enabled}
                  extra={extra}
                  setExtra={setExtra}
                />
              )}
            </>
          )}
        </div>
      </section>
      {round && <p role="status">{checkpointStatus(status, hasDraft)}</p>}
      {saveNotice}
    </main>
  )
}
