import { useState } from 'react'
import { Preview } from './Controls'
import { CAUTION, type Round } from '../domain/types'
import { oneRound } from './exports'

export function Unsaved({
  rounds,
  failure,
  discard,
}: {
  rounds: Round[]
  failure: string
  discard: () => void
}) {
  const [preview, show] = useState(false)
  const [confirmed, confirm] = useState(false)
  const latest = [...new Map(rounds.map((r) => [r.round_id, r])).values()]
  return (
    <section className="centre card stack">
      <h2>Unsaved changes on this device</h2>
      <p>
        {failure} Keep this tab open. Compare the wording below with Rounds. If the other device has newer
        work, keep a separate copy here before using the saved version. This recovery file is a record of
        local changes only. It cannot replace a family backup.
      </p>
      {latest.map((r) => (
        <details key={r.round_id}>
          <summary>{r.prompt_text}</summary>
          <pre>{JSON.stringify(r, null, 2)}</pre>
        </details>
      ))}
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
