import { useChoicePage } from './focus'
import { childCopy as copy } from '../content/copy'
import { useState } from 'react'
import { Shuffle } from 'lucide-react'
import { transition } from '../domain/roundStateMachine'
import type { Round } from '../domain/types'
import { childIdeas, elapsed, pickAny, stretch } from './gameplay'

type Props = {
  round: Round
  edit: (change: (r: Round) => void) => void
  paper: boolean
  extra: string
  setExtra: (text: string) => void
}
export function Finish({ round, edit, paper, extra, setExtra }: Props) {
  const { stage, genre } = round
  const ideas = childIdeas(round)
  const finishEvent = paper ? 'paper' : 'finish'
  const [page, setPage] = useState(0)
  const choices = useChoicePage(page, ideas.length, setPage)
  const selected = ideas.filter((i) => round?.selection.selected_idea_ids.includes(i.idea_id))
  function finish(r: Round) {
    r.stage = transition(r.stage, 'finish')
    r.actions.push('round_complete')
    if (r.timing.enabled) r.timing.round_finished_at = new Date().toISOString()
  }
  function select(method: Round['selection']['method'], ids: string[]) {
    edit((r) => {
      r.selection.method = method
      r.selection.selected_idea_ids = ids
      if (method !== 'none' && r.timing.enabled && !r.selection.timing_recorded) {
        r.selection.choice_latency_ms = elapsed(r.timing, r.timing.selection_started_at, Date.now())
        r.selection.timing_recorded = r.selection.choice_latency_ms !== null
        r.selection.choice_latency_valid = r.selection.timing_recorded
          ? (r.selection.choice_latency_valid ?? true)
          : false
      }
      if (method !== 'none') r.stage = transition(r.stage, 'select')
      else if (finishEvent === 'paper') r.stage = transition(r.stage, 'paper')
      else finish(r)
    })
  }
  function finishStretch(include: boolean) {
    edit((r) => {
      if (include && extra.trim()) r.stretch = extra
      if (finishEvent === 'paper') r.stage = transition(r.stage, 'paper')
      else finish(r)
    })
  }
  return (
    <>
      {stage === 'SELECTION' && (
        <>
          {!!ideas.length && (
            <>
              <p>{copy.actions.changeLater}</p>
              <div className="play-options">
                {ideas.slice(page, page + 3).map((i, index) => (
                  <button
                    ref={index === 0 ? choices.first : undefined}
                    className="play-path"
                    key={i.idea_id}
                    onClick={() => select('child_pick_any', [i.idea_id])}
                  >
                    <strong className="play-words">{i.text}</strong> {copy.selection.pick}
                  </button>
                ))}
              </div>
              <div className="row">
                {ideas.length > 3 && <button onClick={choices.next}>{copy.selection.other}</button>}
                <button onClick={() => select('surprise_me_random_child_idea', [pickAny(ideas).idea_id])}>
                  <Shuffle />
                  {copy.selection.surprise}
                </button>
                <button
                  onClick={() =>
                    select(
                      'keep_all',
                      ideas.map((i) => i.idea_id),
                    )
                  }
                >
                  {copy.selection.all}
                </button>
              </div>
            </>
          )}
          <button onClick={() => select('none', [])}>{copy.selection.none}</button>
        </>
      )}
      {stage === 'OPTIONAL_STRETCH' && (
        <>
          <div className="play-basket">
            {selected.map((i) => (
              <p className="play-words" key={i.idea_id}>
                {i.text}
              </p>
            ))}
          </div>
          <button
            onClick={() =>
              edit((r) => {
                r.stage = transition(r.stage, 'changeSelection')
              })
            }
          >
            {copy.selection.change}
          </button>
          <label>
            {stretch[genre]}
            <textarea
              rows={2}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          </label>
          <div className="row">
            <button disabled={!extra.trim()} className="primary" onClick={() => finishStretch(true)}>
              {copy.selection.add}
            </button>
            <button onClick={() => finishStretch(false)}>{copy.selection.skip}</button>
          </div>
        </>
      )}
      {stage === 'OPTIONAL_OFFLINE_CHECK' &&
        (round.paper_invited ? (
          <>
            <div className="play-basket">
              {(selected.length ? selected : ideas).map((i) => (
                <p className="play-words" key={i.idea_id}>
                  {i.text}
                </p>
              ))}
              {round.stretch && <p className="play-words">{round.stretch}</p>}
            </div>
            <button className="primary" onClick={() => edit(finish)}>
              {copy.selection.finish}
            </button>
          </>
        ) : (
          <div className="row">
            <button
              onClick={() =>
                edit((r) => {
                  r.paper_invited = true
                })
              }
            >
              {copy.selection.quiet}
            </button>
            <button
              onClick={() =>
                edit((r) => {
                  r.paper_invited = false
                  finish(r)
                })
              }
            >
              {copy.selection.no}
            </button>
          </div>
        ))}
    </>
  )
}
