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
  const [draft, preview] = useState<{ review: string; content: string }>()
  const [receipt, setReceipt] = useState('')
  const [enabled, enable] = useState(false)
  const [saving, setSaving] = useState(false)
  const content = draft?.content ?? ''
  const [consent, agree] = useState(false)
  const [stored, view] = useState<{ id: string; backup: unknown; reference: unknown }>()
  async function refresh() {
    const snapshots = await api<Snapshot[]>('/api/parent/snapshots')
    list(snapshots)
    view((current) => (snapshots.some((x) => x.id === current?.id) ? current : undefined))
  }
  const warnings = sensitivePatterns(content)
  return (
    <section className="card stack">
      <h2>Private Cloudflare snapshots</h2>
      <p>
        Optional R2 storage keeps a separate family backup. Individual round deletions leave earlier
        snapshots intact. Delete all removes managed snapshots. Downloaded copies stay under your control.
        Storage charges can apply.
      </p>
      <fieldset className="stack" disabled={saving}>
        <legend>New private snapshot</legend>
        <Check
          label="Allow a new snapshot while this section is open"
          value={enabled}
          set={(value) => {
            enable(value)
            agree(false)
            preview(undefined)
          }}
        />
        {enabled && (
          <>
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
                preview(undefined)
                setReceipt('')
                const { backup, review } = await api<{ backup: unknown; review: string }>(
                  '/api/parent/snapshot-preview',
                )
                preview({ review, content: prettyJSON(backup) })
              }}
            >
              Review current record
            </Action>
            {draft && (
              <>
                <p>
                  This includes exact wording, private names and parent notes. Review the full record before
                  saving. If the record changes, you will need to review it again.
                </p>
                {!!warnings.length && (
                  <p role="alert">
                    Possible {warnings.join(', ')} in this record. Check the wording and notes before saving
                    a copy.
                  </p>
                )}
                <pre tabIndex={0}>{content}</pre>
                <Check value={consent} set={agree} label={'Save a private copy for ' + days + ' days'} />
                <div className="row">
                  <button
                    onClick={() => {
                      preview(undefined)
                      agree(false)
                    }}
                  >
                    Cancel
                  </button>
                  <Action
                    disabled={!consent}
                    job={async () => {
                      setSaving(true)
                      try {
                        const saved = await api<Snapshot>('/api/parent/snapshot', {
                          days,
                          confirm: true,
                          review: draft.review,
                        })
                        setReceipt(
                          'Snapshot saved on ' +
                            saved.created +
                            ' · v' +
                            saved.version +
                            ' · ' +
                            saved.size +
                            ' bytes · ' +
                            saved.days +
                            ' days',
                        )
                        list((previous) => [saved, ...previous.filter((x) => x.id !== saved.id)])
                        preview(undefined)
                        enable(false)
                      } finally {
                        setSaving(false)
                        agree(false)
                      }
                    }}
                  >
                    Create snapshot
                  </Action>
                </div>
              </>
            )}
          </>
        )}
      </fieldset>
      {receipt && <p role="status">{receipt}</p>}
      <p>If a connection was interrupted, check the list before creating another copy.</p>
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
                view({
                  id: item.id,
                  ...(await api<{ backup: unknown; reference: unknown }>('/api/parent/read-snapshot', {
                    id: item.id,
                  })),
                })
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
                  setReceipt('')
                  view(undefined)
                  list((previous) => previous.filter((x) => x.id !== item.id))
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
              <p>
                Restoring replaces the current records and can bring back rounds that were deleted after
                this snapshot.
              </p>
              <Action
                success="Review the replacement below before confirming."
                job={() => validate(stored.reference)}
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
