import { useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CAUTION, type Round } from '../domain/types'
import { Check, Exports, Facts, human, Preview, type Props } from './Controls'
import {
  analysisRequest,
  comparisonCaution,
  limitations,
  oneRound,
  prettyJSON,
  reportCaution,
} from './exports'
import { groups, learning, engagement, proportion } from './assessment'

const keys = [
  'genre',
  'mode',
  'training_or_probe',
  'prompt_seen_before',
  'topic_familiarity',
  'perspective_used',
  'initial_cue_level',
  'input_mode',
  'stage',
] as const
const count = (n: number, unit = 'round') => n + ' ' + unit + (n === 1 ? '' : 's')
const fieldNames = {
  genre: 'Genre',
  mode: 'Activity',
  training_or_probe: 'Round type',
  prompt_seen_before: 'Topic exposure',
  topic_familiarity: 'Familiarity',
  perspective_used: 'Perspective',
  initial_cue_level: 'Starting support',
  input_mode: 'Input method',
  stage: 'Round stage',
}
const emptyDates = { start: '', end: '' }
type Dates = typeof emptyDates
const within = (date: string, d: Dates) => (!d.start || date >= d.start) && (!d.end || date <= d.end)
function DatesForm({ title, dates, set }: { title: string; dates: Dates; set: (value: Dates) => void }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="row">
        <label>
          From
          <input
            type="date"
            value={dates.start}
            max={dates.end}
            onChange={(e) => set({ ...dates, start: e.target.value })}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            value={dates.end}
            min={dates.start}
            onChange={(e) => set({ ...dates, end: e.target.value })}
          />
        </label>
      </div>
    </fieldset>
  )
}

type Rate = ReturnType<typeof proportion>
const fraction = ({ yes, n, missing, percent }: Rate) =>
  (n ? yes + '/' + n + ' (' + percent + '%)' : 'No sample') + ' · ' + missing + ' missing'

function Learning({ rounds }: { rounds: Round[] }) {
  const { rates, included, excluded, interrupted, ...context } = learning(rounds)
  const chart = Object.entries(rates).map(([label, rate], i) => ({ label, id: i + 1, ...rate }))
  return (
    <>
      <p>
        {count(included)} assessed and complete · {excluded} excluded · {interrupted} interrupted.
      </p>
      <p>
        Fresh-topic attempts and paper starts are reported separately, including partial observations. Each
        row counts known outcomes only. Missing includes unobserved outcomes in that group.
      </p>
      {chart.some((c) => c.n > 0) && (
        <div
          className="chart"
          role="img"
          aria-label="Percentage by numbered observation. Counts and missing values follow."
        >
          <ResponsiveContainer width="100%" height={155}>
            <BarChart data={chart}>
              <XAxis dataKey="id" />
              <YAxis width={42} unit="%" domain={[0, 100]} />
              <Tooltip labelFormatter={(id) => chart[Number(id) - 1]?.label} />
              <Bar dataKey="percent" fill="#21726b" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <ol className="rates">
        {chart.map((c) => (
          <li key={c.label}>
            {c.label}
            {/* A fixed-size vector bar stays beside its label across page breaks.
                Printing a responsive chart at the browser width can crop its axes. */}
            {c.percent !== null && (
              <svg className="paper-bar" viewBox="0 0 102 10" width="102" height="10" aria-hidden="true">
                <rect x="1" y="1" width="100" height="8" fill="white" stroke="black" />
                <rect x="1" y="1" width={c.percent} height="8" fill="black" />
              </svg>
            )}
            <strong>{fraction(c)}</strong>
          </li>
        ))}
      </ol>
      <p>
        Support at the start and the median highest support use 0 for the prompt alone and 3 for a full
        question. Change Lab categories count strategy taps only. Open the round to read the child’s own
        words.
      </p>
      <Facts data={context} />
    </>
  )
}
function Adventure({ rounds }: { rounds: Round[] }) {
  return (
    <>
      <p>{CAUTION}</p>
      {engagement(rounds).map(
        ({
          enabled,
          rounds,
          sessions,
          sessionDetails,
          opened,
          continued,
          selected,
          pressure,
          observations,
        }) => (
          <div key={String(enabled)}>
            <h4>
              Rewards {enabled ? 'on' : 'off'} · {count(rounds)} · {count(sessions, 'session')}
            </h4>
            <Facts
              data={{
                ...sessionDetails,
                opened_reward_screen: fraction(opened),
                continued_after_reward: fraction(continued),
                decoration_selected: fraction(selected),
                pressure_reported: fraction(pressure),
                observations,
              }}
            />
          </div>
        ),
      )}
      <p>
        A session groups rounds until Stop, a reload or leaving Parent Mode. Another start means the child
        used Start a visit at the harbour and opened a topic. A parent records whether continuing was
        voluntary or felt pressured. See Learning Process for transfer.
      </p>
    </>
  )
}

export function Reports({
  panel,
  family,
  reload,
  open,
}: Props & { panel: string; open: (id: string) => void }) {
  const [filters, filter] = useState<Record<string, string>>({})
  const comparing = panel === 'Reports'
  const dates = [...new Set(family.rounds.map((r) => r.local_date))].sort()
  const split = comparing && dates.length >= 2 ? Math.floor(dates.length / 2) : 0
  const [recent, setRecent] = useState({ ...emptyDates, start: split ? dates[split] : '' })
  const [baseline, setBaseline] = useState({ ...emptyDates, end: split ? dates[split - 1] : '' })
  const [raw, include] = useState(false),
    [request, show] = useState(false)
  const filtered = family.rounds.filter((r) =>
    keys.every((key) => !filters[key] || String(r[key]) === filters[key]),
  )
  const periods = (
    comparing
      ? [
          { ...baseline, name: 'Baseline' },
          { ...recent, name: 'Comparison' },
        ]
      : [{ ...recent, name: panel }]
  ).map((d) => {
    const rounds = filtered.filter((r) => within(r.local_date, d))
    const sets = groups(rounds, (r) => r.training_or_probe)
    const paper = (family.paper ?? []).filter((p) => within(p.date, d))
    return {
      ...d,
      rounds,
      summary: {
        filters,
        learning: Object.fromEntries(sets.map(([key, items]) => [key, learning(items)])),
        fresh_paper_by_date: paper,
        adventure: engagement(rounds),
      },
    }
  })
  const pseudonym = family.settings.pseudonym
  const printText = comparing
    ? prettyJSON({
        pseudonym,
        interpretation_caution: reportCaution(periods),
        periods: periods.map(({ rounds, summary, ...dates }) => ({
          ...dates,
          ...summary,
          fresh_paper_by_date: summary.fresh_paper_by_date.map((p) => p.writing),
          raw_fragments: raw ? rounds.map((r) => [r.prompt_text, r.raw_ideas]) : undefined,
        })),
      })
    : undefined
  const overlap = comparing && (!baseline.end || !recent.start || baseline.end >= recent.start)
  const caution = comparisonCaution(periods)
  return (
    <>
      <section className="card stack">
        <h2 tabIndex={-1}>
          {panel} · {pseudonym}
        </h2>
        <details className="no-print filters" open={comparing}>
          <summary>Filter by topic, support or date</summary>
          <div className="fields">
            {keys.map((key) => (
              <label key={key}>
                {fieldNames[key]}
                <select
                  value={filters[key] ?? ''}
                  onChange={(e) => filter({ ...filters, [key]: e.target.value })}
                >
                  <option value="">All</option>
                  {[...new Set(family.rounds.map((r) => String(r[key])))].map((v) => (
                    <option key={v} value={v}>
                      {key === 'prompt_seen_before' ? (v === 'true' ? 'Seen' : 'Fresh') : human(v)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="row no-print">
            {comparing && <DatesForm title="Baseline" dates={baseline} set={setBaseline} />}
            <DatesForm title={comparing ? 'Comparison' : 'Period'} dates={recent} set={setRecent} />
            <button
              onClick={() => {
                filter({})
                setRecent(emptyDates)
                setBaseline(emptyDates)
              }}
            >
              Clear filters
            </button>
          </div>
        </details>
        <p>
          Showing ·{' '}
          {Object.entries(filters)
            .filter(([, v]) => v)
            .map(([k, v]) => human(k) + ' ' + human(v))
            .join(', ') || 'All rounds'}
        </p>
        {panel !== 'Rounds' && <p>{limitations}</p>}
        {comparing && <div role="status">{caution && <p className="notice">{caution}</p>}</div>}
        {overlap && (
          <p role="alert">
            Choose a baseline end before the comparison starts. Open or overlapping dates may include the
            same records twice.
          </p>
        )}
        {comparing && (
          <Check label="Include original prompts and fragments when printing" value={raw} set={include} />
        )}
      </section>
      {periods.map((p) => (
        <section key={p.name} className="card stack">
          <h3>
            {p.name} · {p.start || 'First record'} to {p.end || 'latest record'} · {count(p.rounds.length)}
          </h3>
          {!p.rounds.length && <p>No saved rounds in this selection.</p>}
          {p.rounds.length === 1 && panel !== 'Rounds' && <p>{oneRound}</p>}
          {(comparing || panel === 'Learning Process') && (
            <>
              {comparing && <h3>Learning Process</h3>}
              {groups(p.rounds, (r) => r.training_or_probe).map(([type, records]) => (
                <div key={type}>
                  <h4>
                    {human(type)} · {count(records.length, 'record')}
                  </h4>
                  <Learning rounds={records} />
                </div>
              ))}
              <p>
                Fresh paper starts without a game plan, filtered by date only ·{' '}
                {fraction(
                  proportion(p.summary.fresh_paper_by_date, (p) =>
                    p.writing.attempted ? p.writing.started_without_content_prompt : null,
                  ),
                )}
              </p>
            </>
          )}
          {(comparing || panel === 'Adventure Engagement') && (
            <>
              {comparing && <h3>Adventure Engagement</h3>}
              <Adventure rounds={p.rounds} />
            </>
          )}
          <div className="history no-print">
            {p.rounds.map((r) => (
              <button key={r.round_id} data-round-id={r.round_id} onClick={() => open(r.round_id)}>
                <small>
                  {r.local_date} · {human(r.training_or_probe)} · {human(r.stage)}
                </small>
                <span>{r.prompt_text}</span>
              </button>
            ))}
          </div>
          {raw &&
            p.rounds.map((r) => (
              <article key={r.round_id}>
                <strong>{r.prompt_text}</strong>
                {r.raw_ideas.map((i) => (
                  <p key={i.idea_id} className="exact">
                    {i.provenance} · {i.text}
                  </p>
                ))}
              </article>
            ))}
        </section>
      ))}
      {(comparing || panel === 'Rounds') && (
        <section className="card no-print stack">
          <Exports
            restore_id={family.restore_id}
            key={JSON.stringify({ filters, baseline, recent, raw })}
            periods={periods}
            pseudonym={pseudonym}
            reload={reload}
            printText={comparing ? printText : undefined}
          />
          {comparing && (
            <>
              <h3>Optional review cycle</h3>
              <Facts
                data={{
                  weeks_1_to_2: 'Establish a baseline with comparable prompts. Record starting support.',
                  weeks_3_to_4: 'Practise strategies with guidance.',
                  weeks_5_to_6: 'Try fewer cues where appropriate. Record any need for support.',
                  weeks_7_to_8: 'Observe unseen prompts and writing on paper.',
                  end_of_week_8: 'Review patterns, comfort and uncertainties. Choose what to try.',
                  every_4_to_6_weeks: 'Revisit comparable records and decide what to practise.',
                }}
              />
              <button onClick={() => show(true)}>Optional analysis request</button>
              {request && (
                <Preview
                  output={{ content: analysisRequest + '\n\n' + CAUTION }}
                  close={() => show(false)}
                  reload={reload}
                />
              )}
            </>
          )}
        </section>
      )}
    </>
  )
}
