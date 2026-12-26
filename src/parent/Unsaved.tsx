import { useState } from 'react'
import { Preview } from './Controls'
import { CAUTION, type Round } from '../domain/types'
import { oneRound } from './exports'

export function Unsaved({
  rounds,
  saved,
  failure,
  discard,
}: {
  rounds: Round[]
  saved: Round[]
  failure: string
  discard: () => void
}) {
  const [preview, show] = useState(false)
  const [confirmed, confirm] = useState(false)
  const latest = [...new Map(rounds.map((r) => [r.round_id, r])).values()]
  const confirmedById = new Map(saved.map((r) => [r.round_id, r]))
  return (
    <section className="centre card stack no-print" aria-label="Pending changes">
      <h2>Unsaved changes on this device</h2>
      <p>
        {failure} Keep this tab open. Expand a topic to compare the two copies. If the other device has
        newer work, keep a separate copy here before using the saved version. This recovery file is a record
        of local changes only. It cannot replace a family backup.
      </p>
      {latest.map((r) => {
        const remote = confirmedById.get(r.round_id)
        return (
          <details key={r.round_id}>
            <summary>{r.prompt_text}</summary>
            <div className="copy-comparison">
              <div>
                <h3>On this device</h3>
                <p>Awaiting confirmation</p>
                <Fragments round={r} />
              </div>
              <div>
                <h3>Saved copy</h3>
                {remote ? (
                  <>
                    <p>Revision {remote.revision}</p>
                    <Fragments round={remote} />
                  </>
                ) : (
                  <p>No matching round in the saved history.</p>
                )}
              </div>
            </div>
            <details>
              <summary>All unconfirmed fields</summary>
              <pre>{JSON.stringify(r, null, 2)}</pre>
            </details>
            {remote && (
              <details>
                <summary>All saved fields</summary>
                <pre>{JSON.stringify(remote, null, 2)}</pre>
              </details>
            )}
          </details>
        )
      })}
      <button onClick={() => show(true)}>Review local copy</button>
      {preview && (
        <Preview
          output={{
            file: 'isle-unsaved.json',
            content: JSON.stringify({ caution: CAUTION + ' ' + oneRound, unconfirmed: latest }, null, 2),
          }}
          close={() => show(false)}
          reload={async () => {}}
        />
      )}
      {failure && (
        <>
          <label>
            <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} /> I
            understand that all unsaved changes in this tab will be discarded.
          </label>
          <button disabled={!confirmed} onClick={discard}>
            Discard local changes and load saved records
          </button>
        </>
      )}
    </section>
  )
}

function Fragments({ round }: { round: Round }) {
  return (
    <>
      <p>{round.stage.toLowerCase().replaceAll('_', ' ')}</p>
      {round.raw_ideas.length ? (
        <ol>
          {round.raw_ideas.map((idea) => (
            <li key={idea.idea_id}>
              <small>{idea.provenance.replaceAll('_', ' ')}</small>
              <p>{idea.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p>No fragments recorded.</p>
      )}
      {round.stretch != null && (
        <>
          <strong>Stretch</strong>
          <p>{round.stretch}</p>
        </>
      )}
    </>
  )
}
