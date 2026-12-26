import { useState } from "react";
import { Shuffle } from "lucide-react";
import { transition } from "../domain/roundStateMachine";
import type { Round } from "../domain/types";
import { childIdeas, elapsed, pickAny, stretch } from "./gameplay";

type Props = { round: Round; edit: (change: (r: Round) => void) => void; paper: boolean };
export function Finish({ round, edit, paper }: Props) {
  const { stage, genre } = round;
  const ideas = childIdeas(round);
  const finishEvent = paper ? "paper" : "finish";
  const [page, setPage] = useState(0);
  const [extra, setExtra] = useState("");
  const selected = ideas.filter((i) => round?.selection.selected_idea_ids.includes(i.idea_id));
  function finish(r: Round) {
    r.stage = transition(r.stage, "finish");
    r.actions.push("round_complete");
    if (r.timing.enabled) r.timing.round_finished_at = new Date().toISOString();
  }
  function select(method: Round["selection"]["method"], ids: string[]) {
    edit((r) => {
      r.selection.method = method;
      r.selection.selected_idea_ids = ids;
      if (method !== "none" && r.timing.enabled && !r.selection.timing_recorded) {
        r.selection.choice_latency_ms = elapsed(r.timing, r.timing.selection_started_at, Date.now());
        r.selection.timing_recorded = r.selection.choice_latency_ms !== null;
        r.selection.choice_latency_valid = r.selection.timing_recorded
          ? (r.selection.choice_latency_valid ?? true)
          : false;
      }
      if (method !== "none") r.stage = transition(r.stage, "select");
      else if (finishEvent === "paper") r.stage = transition(r.stage, "paper");
      else finish(r);
    });
  }
  function finishStretch(include: boolean) {
    edit((r) => {
      if (include && extra.trim()) r.stretch = extra;
      if (finishEvent === "paper") r.stage = transition(r.stage, "paper");
      else finish(r);
    });
  }
  return (
    <>
      {stage === "SELECTION" && (
        <>
          {!!ideas.length && (
            <>
              <p>You can change it later.</p>
              <div className="play-options" aria-live="polite">
                {ideas.slice(page, page + 3).map((i) => (
                  <button
                    className="play-path"
                    key={i.idea_id}
                    onClick={() => select("child_pick_any", [i.idea_id])}
                  >
                    <strong className="play-words">{i.text}</strong> Pick this
                  </button>
                ))}
              </div>
              <div className="row">
                {ideas.length > 3 && (
                  <button onClick={() => setPage(page + 3 >= ideas.length ? 0 : page + 3)}>
                    Show other ideas
                  </button>
                )}
                <button onClick={() => select("surprise_me_random_child_idea", [pickAny(ideas).idea_id])}>
                  <Shuffle />
                  Surprise me
                </button>
                <button
                  onClick={() =>
                    select(
                      "keep_all",
                      ideas.map((i) => i.idea_id),
                    )
                  }
                >
                  Keep them all
                </button>
              </div>
            </>
          )}
          <button onClick={() => select("none", [])}>Finish without choosing</button>
        </>
      )}
      {stage === "OPTIONAL_STRETCH" && (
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
                r.stage = transition(r.stage, "changeSelection");
              })
            }
          >
            Change my choice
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
              Add and finish
            </button>
            <button onClick={() => finishStretch(false)}>Finish without stretching</button>
          </div>
        </>
      )}
      {stage === "OPTIONAL_OFFLINE_CHECK" &&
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
              Finish
            </button>
          </>
        ) : (
          <div className="row">
            <button
              onClick={() =>
                edit((r) => {
                  r.paper_invited = true;
                })
              }
            >
              Yes, quiet time
            </button>
            <button
              onClick={() =>
                edit((r) => {
                  r.paper_invited = false;
                  finish(r);
                })
              }
            >
              No, thanks
            </button>
          </div>
        ))}
    </>
  );
}
