import { useId, useLayoutEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import { normalise, type Observation, type Round } from '../domain/types'
import { Action, Check, Choice, Count, Exports, Facts, Note, type Props } from './Controls'
import { deletionNotice, oneRound } from './exports'

const learningTags =
  'entered topic easily · resisted first-person framing · third-person framing helped · wanted to choose too early · seemed stuck choosing · Surprise me helped · asked to stop · appeared relaxed · appeared pressured · topic seemed unfamiliar · knew facts but did not enter scenario · other'.split(
    ' · ',
  )
const adventureTags =
  'noticed island change happily · ignored reward screen · chose cosmetic quickly · chose later · asked about next reward · asked how many rounds remain · wanted another round after harbour · stopped comfortably despite reward · reward seemed distracting · reward seemed pressuring · reward system hidden this session · island opened · notifications silent · stopped after a reward · skipped after a reward · voluntarily started another round from the harbour · other'.split(
    ' · ',
  )
const toggle = (arr: string[], id: string) =>
  arr.includes(id) ? arr.filter((i) => i !== id) : [...arr, id]
type Writing = Round['optional_offline_writing']
function PaperForm({
  data,
  set,
  fresh,
}: {
  data: Writing
  set: (value: Writing) => void
  fresh?: boolean
}) {
  return (
    <div className="fields">
      <Choice
        label="Writing attempted"
        value={data.attempted}
        set={(v) => set({ ...data, attempted: v })}
      />
      <Choice
        label="Started without a content suggestion"
        value={data.started_without_content_prompt}
        set={(v) => set({ ...data, started_without_content_prompt: v })}
      />
      {!fresh && (
        <Choice
          label="Used the saved game plan"
          value={data.child_used_game_plan}
          set={(v) => set({ ...data, child_used_game_plan: v })}
        />
      )}
      <Count
        label="Adult content prompts"
        value={data.adult_content_prompts_count}
        set={(v) => set({ ...data, adult_content_prompts_count: v })}
      />
      <Count
        label="Child-generated planning notes"
        value={data.child_generated_plan_notes}
        set={(v) => set({ ...data, child_generated_plan_notes: v })}
      />
    </div>
  )
}
// Keep submitted fields unchanged until history catches up. If the write
// was confirmed and only the read failed, a retry must skip the write.
function useObservationSave(reload: Props['reload']) {
  const [phase, setPhase] = useState<'idle' | 'pending' | 'refresh'>('idle')
  async function save(write: () => Promise<void>) {
    setPhase('pending')
    if (phase !== 'refresh') {
      try {
        await write()
      } catch (error) {
        setPhase('idle')
        throw error
      }
    }
    try {
      await reload()
    } catch {
      setPhase('refresh')
      throw new Error('Saved. History could not be refreshed. Retry the refresh to see the saved record.')
    }
    setPhase('idle')
  }
  return { save, pending: phase === 'pending', locked: phase !== 'idle', refresh: phase === 'refresh' }
}

export function Paper({ family, reload }: Props) {
  const initial = {
    date: '',
    prompt: '',
    notes: null as string | null,
    writing: {
      attempted: null,
      started_without_content_prompt: null,
      adult_content_prompts_count: null,
      child_used_game_plan: false,
      child_generated_plan_notes: null,
    } as Writing,
  }
  const [data, set] = useState(() => ({ ...initial, observation_id: crypto.randomUUID() }))
  const submission = useObservationSave(reload)
  return (
    <section className="card stack">
      <h2>Fresh writing on paper</h2>
      <p>
        Use this for an unseen topic tried without a game plan. For a saved topic, add a paper observation
        under Rounds.
      </p>
      <fieldset className="stack entry" aria-label="Paper observation" disabled={submission.locked}>
        <div className="fields">
          <label>
            Date
            <input type="date" value={data.date} onChange={(e) => set({ ...data, date: e.target.value })} />
          </label>
          <label>
            Topic
            <input value={data.prompt} onChange={(e) => set({ ...data, prompt: e.target.value })} />
          </label>
        </div>
        <PaperForm fresh data={data.writing} set={(writing) => set({ ...data, writing })} />
        <Note
          label="Generating before choosing, character use, strategy recall, comfort or help"
          value={data.notes}
          set={(notes) => set({ ...data, notes })}
        />
      </fieldset>
      {submission.pending && <p role="status">Updating paper history…</p>}
      <Action
        validateCounts
        disabled={!data.prompt.trim() || !data.date}
        job={async () => {
          await submission.save(async () => {
            try {
              await api('/api/parent/paper', { ...data, restore_id: family.restore_id })
            } catch (error) {
              if (error instanceof ApiError) throw error
              throw new Error(
                'Save not confirmed. Keep this tab open and retry the same observation when connected.',
              )
            }
          })
          set({ ...initial, observation_id: crypto.randomUUID() })
        }}
      >
        {submission.refresh ? 'Refresh history' : 'Save paper observation'}
      </Action>
      {(family.paper ?? []).map(({ observation_id, ...record }, index) => (
        <details key={observation_id ?? index}>
          <summary>
            {record.date} · {record.prompt}
          </summary>
          <Facts data={record} />
        </details>
      ))}
    </section>
  )
}

export function Review({
  family,
  reload,
  round,
  back,
  saved,
  onSaved,
}: Props & { round: Round; back: () => void; saved: boolean; onSaved: () => void }) {
  const [r, setDraft] = useState(round)
  const submission = useObservationSave(reload)
  const [dirty, markDirty] = useState(false)
  const set = (draft: Round) => {
    markDirty(true)
    setDraft(draft)
  }
  const [chosen, choose] = useState<string[]>([])
  const [mode, change] = useState('keep')
  const [confirm, agree] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const confirmation = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    // Saving remounts this review at its new revision. Keep focus on any
    // persistent control the parent moved to while waiting for the save.
    if (confirmation.current) {
      if (document.activeElement === document.body) confirmation.current.focus()
    } else heading.current?.focus()
  }, [])
  const o = r.observation,
    a = r.reward_context,
    help = r.assistance,
    transfer = r.transfer_metrics
  const observation = (values: Partial<Observation>) => set({ ...r, observation: { ...o, ...values } })
  const groups = r.parent_semantic_duplicate_groups
  const children = r.raw_ideas.filter((i) => i.provenance === 'child')
  const selectedCount = new Set(
    children.filter((i) => chosen.includes(i.idea_id)).map((i) => normalise(i.text)),
  ).size
  const groupId = useId()
  const grouping = useRef<HTMLDetailsElement>(null)
  const lastGroup = useRef<HTMLButtonElement>(null)
  const groupCount = useRef(groups.length)
  useLayoutEffect(() => {
    if (groups.length > groupCount.current) lastGroup.current?.focus()
    if (groups.length < groupCount.current)
      grouping.current?.querySelector<HTMLInputElement>('input:checked')?.focus()
    groupCount.current = groups.length
  }, [groups.length])
  const reviewed = new Set(
    children.filter((i) => groups.flat().includes(i.idea_id)).map((i) => normalise(i.text)),
  )
  const linked = (id: string) => {
    const text = normalise(children.find((i) => i.idea_id === id)!.text)
    return children.filter((i) => normalise(i.text) === text).map((i) => i.idea_id)
  }
  const words = (ids: string[]) => ids.map((id) => r.raw_ideas.find((i) => i.idea_id === id)?.text)
  const tags = (field: 'learning_tags' | 'adventure_tags', choices: string[]) => (
    <div className="fields">
      {choices.map((t) => (
        <Check
          key={t}
          label={t}
          value={o[field].includes(t)}
          set={() => observation({ [field]: toggle(o[field], t) })}
        />
      ))}
    </div>
  )
  return (
    <>
      <section className="card stack">
        <div className="row">
          <button onClick={back}>All rounds</button>
          <span>
            {r.local_date} · {r.training_or_probe}
          </span>
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {r.prompt_text}
        </h2>
        <Facts
          data={{
            version: r.prompt_version,
            genre: r.genre,
            mode: r.mode,
            stage: r.stage,
            seen_before: r.prompt_seen_before,
            familiarity: r.topic_familiarity,
            distance: r.hypothetical_distance_start,
            perspective: r.perspective_used,
            input: r.input_mode,
          }}
        />
        <h3>Exact fragments</h3>
        {r.raw_ideas.length === 0 && <p>No fragments recorded.</p>}
        <ol>
          {r.raw_ideas.map((i) => (
            <li key={i.idea_id}>
              <span className="exact">{i.text}</span>
              <small>
                {' '}
                · {i.provenance} · {i.input_mode} · {i.operator_tag}
              </small>
            </li>
          ))}
        </ol>
        <Facts
          data={{
            bridge: r.bridge,
            game_frames: r.game_supplied_content,
            strategy_taps: r.strategy_taps,
            initial_support: r.initial_cue_level,
            highest_support: r.highest_support_used,
            cues: r.cue_history,
            assistance: r.assistance,
            selection: r.selection.method,
            selected: words(r.selection.selected_idea_ids),
            stretch: r.stretch,
            exit: r.skips,
            transfer: r.transfer_metrics,
            paper: r.optional_offline_writing,
            missing: r.missing_data,
          }}
        />
        <details>
          <summary>Saved island context</summary>
          <Facts data={a} />
        </details>
        <p>{oneRound}</p>
      </section>
      <section
        className="card stack"
        onInput={({ target }) => {
          if (target instanceof HTMLInputElement && target.type === 'number') markDirty(true)
        }}
      >
        <h2>Observations</h2>
        <fieldset className="stack entry" aria-label="Round observations" disabled={submission.locked}>
          <p>
            Leave unknowns blank. Enter zero only when observed. Scribing the child’s words is separate from
            giving them an idea.
          </p>
          <Note
            label="Parent observation"
            value={r.parent_observation}
            set={(v) => set({ ...r, parent_observation: v })}
          />
          <Note
            label="Clarification or transcription correction"
            value={o.clarification}
            set={(v) => observation({ clarification: v })}
          />
          <div className="fields">
            <Count
              label="Adult content ideas given"
              recorded={r.raw_ideas.filter((i) => i.provenance === 'adult_content_help').length}
              value={help.adult_content_ideas_given}
              set={(v) => set({ ...r, assistance: { ...help, adult_content_ideas_given: v } })}
            />
            <Count
              label="Adult strategy reminders"
              recorded={r.raw_ideas.filter((i) => i.provenance === 'adult_strategy_prompt').length}
              value={help.adult_strategy_reminders}
              set={(v) => set({ ...r, assistance: { ...help, adult_strategy_reminders: v } })}
            />
            <Choice
              label="Interrupted"
              value={o.interrupted}
              set={(v) => observation({ interrupted: v })}
            />
            <Choice
              label="Distress observed"
              value={o.distress}
              set={(v) => observation({ distress: v })}
            />
            <Choice
              label="Topic inaccessible"
              value={o.inaccessible}
              set={(v) => observation({ inaccessible: v })}
            />
            {transfer && (
              <>
                <Choice
                  label="Fresh topic attempted"
                  value={children.length ? true : transfer.attempted}
                  lockedReason={
                    children.length ? 'A recorded child idea confirms this attempt.' : undefined
                  }
                  set={(v) => set({ ...r, transfer_metrics: { ...transfer, attempted: v } })}
                />
                {r.stage === 'CHILD_COMPLETE' && (
                  <Choice
                    label="Completed without adult content help"
                    value={transfer.completed_without_adult_content_help}
                    set={(v) =>
                      set({
                        ...r,
                        transfer_metrics: { ...transfer, completed_without_adult_content_help: v },
                      })
                    }
                  />
                )}
              </>
            )}
          </div>
          <Check
            label="I assessed this observation"
            value={o.assessed}
            set={(v) => observation({ assessed: v })}
          />
          <Check
            label="Exclude invalid measurement"
            value={o.invalid}
            set={(v) => observation({ invalid: v })}
          />
          <details>
            <summary>Learning observations</summary>
            {tags('learning_tags', learningTags)}
            <Note label="Context or limitations" value={o.notes} set={(v) => observation({ notes: v })} />
          </details>
          <details>
            <summary>Adventure observations</summary>
            {tags('adventure_tags', adventureTags)}
            <Choice
              label="Pressure observed"
              value={o.pressure}
              set={(v) => observation({ pressure: v })}
            />
            <Choice
              label="Voluntarily continued after reward"
              value={a.continued_voluntarily_after_reward}
              set={(v) => set({ ...r, reward_context: { ...a, continued_voluntarily_after_reward: v } })}
            />
            <Note
              label="Island notes"
              value={a.reward_related_parent_observation}
              set={(v) => set({ ...r, reward_context: { ...a, reward_related_parent_observation: v } })}
            />
          </details>
          <details>
            <summary>Writing on paper</summary>
            <PaperForm
              data={r.optional_offline_writing}
              set={(v) => set({ ...r, optional_offline_writing: v })}
            />
            <Note
              label="Choosing, character use, strategy recall, comfort or help"
              value={o.paper_notes}
              set={(v) => observation({ paper_notes: v })}
            />
          </details>
          <details ref={grouping}>
            <summary aria-describedby={groupId + '-counts'}>Review similar ideas</summary>
            <p id={groupId + '-counts'}>
              {r.raw_idea_count} child fragments · {r.automatic_exact_distinct_count} exact distinct ·{' '}
              {round.distinct_idea_count} saved ({round.distinct_count_method})
            </p>
            <p id={groupId + '-instructions'}>
              Select at least two distinct ideas with similar meanings. Exact matches move together.
              Comparison ignores case and extra spacing, preserving punctuation. Save to apply your changes.
            </p>
            {groups.map((group, index) => (
              <div key={group[0]} className="row">
                <span className="exact" id={groupId + '-' + index}>
                  {words(group).join(' / ')}
                </span>
                <button
                  ref={index === groups.length - 1 ? lastGroup : undefined}
                  aria-describedby={groupId + '-' + index}
                  onClick={() => {
                    set({ ...r, parent_semantic_duplicate_groups: groups.filter((g) => g !== group) })
                    choose(group)
                  }}
                >
                  Ungroup and edit group {index + 1}
                </button>
              </div>
            ))}
            {children.map((i, index) =>
              reviewed.has(normalise(i.text)) ? null : (
                <Check
                  key={i.idea_id}
                  label={`Idea ${index + 1} · ${i.text}`}
                  value={chosen.includes(i.idea_id)}
                  set={() =>
                    choose(
                      chosen.includes(i.idea_id)
                        ? chosen.filter((id) => !linked(i.idea_id).includes(id))
                        : [...chosen, ...linked(i.idea_id)],
                    )
                  }
                />
              ),
            )}
            <p id={groupId + '-selected'} role="status">
              {selectedCount} distinct {selectedCount === 1 ? 'idea' : 'ideas'} selected
            </p>
            <button
              aria-describedby={groupId + '-instructions ' + groupId + '-selected'}
              disabled={selectedCount < 2}
              onClick={() => {
                set({ ...r, parent_semantic_duplicate_groups: [...groups, chosen] })
                choose([])
              }}
            >
              Group selected ideas
            </button>
          </details>
          {r.timing.enabled && (
            <details>
              <summary>Research timing</summary>
              <Facts
                data={{
                  ...r.timing,
                  choice_latency_ms: r.selection.choice_latency_ms,
                  choice_latency_valid: r.selection.choice_latency_valid,
                }}
              />
              <button
                onClick={() =>
                  set({
                    ...r,
                    timing: {
                      ...r.timing,
                      first_idea_latency_valid: r.timing.first_idea_latency_ms === null ? null : false,
                    },
                    selection: {
                      ...r.selection,
                      choice_latency_valid: r.selection.choice_latency_ms === null ? null : false,
                    },
                  })
                }
              >
                Invalidate recorded times
              </button>
              <Note
                label="Timing notes"
                value={r.timing.notes ?? null}
                set={(v) => set({ ...r, timing: { ...r.timing, notes: v ?? '' } })}
              />
            </details>
          )}
        </fieldset>
        {submission.pending && <p role="status">Updating round history…</p>}
        <Action
          validateCounts
          job={() =>
            submission.save(async () => {
              await api('/api/parent/observe', { round: r, restore_id: family.restore_id })
              onSaved()
            })
          }
        >
          {submission.refresh ? 'Refresh history' : 'Save observations'}
        </Action>
        {saved && !dirty && (
          <p role="status" tabIndex={-1} ref={confirmation}>
            Observations saved.
          </p>
        )}
        {dirty && !submission.locked && (
          <p>Save your edits before leaving this page. Exports use the last confirmed record.</p>
        )}
      </section>
      <section className="card">
        <Exports
          restore_id={family.restore_id}
          periods={[{ name: 'Single round', start: r.local_date, end: r.local_date, rounds: [round] }]}
          reload={reload}
          pseudonym={family.settings.pseudonym}
          round={round}
        />
      </section>
      <details className="card">
        <summary>Delete this round</summary>
        <p>
          The original fragments and notes will be removed. Private snapshots, where enabled, keep earlier
          copies. Minimal seen-topic history protects fresh topics. {deletionNotice}
        </p>
        <label>
          Adventure memory
          <select
            value={mode}
            onChange={(e) => {
              change(e.target.value)
              agree(false)
            }}
          >
            <option value="keep">Keep island history (recommended)</option>
            <option value="remove">Remove linked events and keep chosen decorations</option>
            <option value="rewind">Fully rewind linked progress and decorations</option>
          </select>
        </label>
        {mode !== 'keep' && (
          <p>
            Recalculate progress without this round’s {a.reward_event_ids.length} linked events.{' '}
            {mode === 'rewind'
              ? 'Related decorations may disappear.'
              : 'Chosen decorations remain in history.'}
          </p>
        )}
        <Check label="Remove this round with the selected adventure option" value={confirm} set={agree} />
        <div className="row">
          <button onClick={back}>Cancel</button>
          <Action
            danger
            disabled={!confirm}
            job={async () => {
              await api('/api/parent/delete', {
                restore_id: family.restore_id,
                round_id: r.round_id,
                revision: r.revision,
                mode,
                confirm: true,
              })
              await reload()
              back()
            }}
          >
            Confirm deletion
          </Action>
        </div>
      </details>
    </>
  )
}
