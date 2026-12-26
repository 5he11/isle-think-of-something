import { useState } from 'react'
import { api } from '../api'
import { Action, Check, Preview, type Props } from './Controls'
import { prettyJSON, sensitivePatterns } from './exports'

type Snapshot = { id: string; created: string; version: string; size: number; days: number }
export function Snapshots({
  reload,
  validate,
}: {
  reload: Props['reload']
  validate: (backup: unknown) => Promise<void>
}) {
  const [items, list] = useState<Snapshot[]>([])
  const [days, retain] = useState(7)
  const [content, preview] = useState('')
  const [consent, agree] = useState(false)
  const [stored, view] = useState<{ id: string; backup: unknown }>()
  async function refresh() {
    list(await api<Snapshot[]>('/api/parent/snapshots'))
  }
  const warnings = sensitivePatterns(content)
  return (
    <section className="card stack">
      <h2>Private Cloudflare snapshots</h2>
      <p>
        Optional R2 storage keeps a separate family backup. Individual round deletions leave earlier snapshots
        intact. Delete all removes managed snapshots. Downloaded copies stay under your control. Storage
        charges can apply.
      </p>
      <label>
        Keep the new snapshot for
        <select
          value={days}
          onChange={(e) => {
            retain(Number(e.target.value))
            agree(false)
          }}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </label>
      <Action
        success=""
        job={async () => {
          agree(false)
          preview(prettyJSON(await api('/api/parent/backup')))
        }}
      >
        Review current record
      </Action>
      {content && (
        <>
          <p>Any recent changes on other devices will be included. Check the latest record before saving.</p>
          {!!warnings.length && (
            <p role="alert">
              Possible {warnings.join(', ')} in this record. Check the wording and notes before saving a copy.
            </p>
          )}
          <pre tabIndex={0}>{content}</pre>
          <Check value={consent} set={agree} label={'Save a private copy for ' + days + ' days'} />
          <div className="row">
            <button onClick={() => preview('')}>Cancel</button>
            <Action
              disabled={!consent}
              job={async () => {
                await api('/api/parent/snapshot', { days, confirm: true })
                preview('')
                agree(false)
                await refresh()
              }}
            >
              Create snapshot
            </Action>
          </div>
        </>
      )}
      <Action job={refresh} success="Snapshot list updated.">
        List stored snapshots
      </Action>
      {items.map((item) => (
        <details key={item.id}>
          <summary>
            {item.created} · v{item.version} · {item.size} bytes · {item.days} days
          </summary>
          <div className="row">
            <Action
              success=""
              job={async () =>
                view({ id: item.id, backup: await api('/api/parent/read-snapshot', { id: item.id }) })
              }
            >
              Review stored copy
            </Action>
            <details>
              <summary>Remove snapshot</summary>
              <Action
                danger
                job={async () => {
                  await api('/api/parent/delete-snapshot', { id: item.id, confirm: true })
                  view(undefined)
                  await refresh()
                }}
              >
                Confirm snapshot deletion
              </Action>
            </details>
          </div>
          {stored?.id === item.id && (
            <>
              <Preview
                output={{ file: 'isle-snapshot.json', content: prettyJSON(stored.backup) }}
                close={() => view(undefined)}
                reload={reload}
              />
              <Action
                success="Review the replacement below before confirming."
                job={() => validate(stored.backup)}
              >
                Validate for restore
              </Action>
            </>
          )}
        </details>
      ))}
    </section>
  )
}
