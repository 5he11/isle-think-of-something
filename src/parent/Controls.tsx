import { useId, useState, type ReactNode } from 'react'
import type { Family, Round, Settings } from '../domain/types'
import { api } from '../api'
import {
  valueText,
  sensitivePatterns,
  exportRecords,
  copyForChatGPT,
  type Period,
  type Format,
} from './exports'

export type Props = { family: Family; reload: () => Promise<void> }
// Keep the draft's original revision through unrelated family refreshes.
// Only a successful settings write can advance it while this form is open.
export function useSettingsSave({ family, reload }: Props) {
  const [revision, setRevision] = useState(family.settings_revision)
  return async (edit: { settings: Settings } | { bank_reviewed: boolean }) => {
    const saved = await api<{ settings_revision: string }>('/api/parent/settings', {
      restore_id: family.restore_id,
      settings_revision: revision,
      ...edit,
    })
    setRevision(saved.settings_revision)
    await reload()
  }
}

export const human = (s: string) =>
  s
    .replaceAll('_', ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
export function Facts({ data }: { data: object }) {
  return (
    <dl className="facts">
      {Object.entries(data).map(([key, val]) => (
        <div key={key}>
          <dt>{human(key)}</dt>
          <dd>{valueText(val) || 'None recorded'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Check({
  label,
  value,
  set,
}: {
  label: string
  value: boolean
  set: (value: boolean) => void
}) {
  return (
    <label className="tick">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
}
export function Choice({
  label,
  value,
  set,
  lockedReason,
}: {
  label: string
  value: boolean | null
  set: (value: boolean | null) => void
  lockedReason?: string
}) {
  const id = useId()
  const field = (
    <label>
      {label}
      <select
        value={value === null ? '' : String(value)}
        disabled={!!lockedReason}
        aria-describedby={lockedReason ? id : undefined}
        onChange={(e) => set(!e.target.value ? null : e.target.value === 'true')}
      >
        <option value="">Unobserved</option>
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    </label>
  )
  if (!lockedReason) return field
  return (
    <div>
      {field}
      <p id={id}>{lockedReason}</p>
    </div>
  )
}
export function Count({
  label,
  value,
  set,
  range,
  recorded = 0,
}: {
  label: string
  value: number | null
  set: (value: number | null) => void
  range?: [number, number]
  recorded?: number
}) {
  const id = useId()
  // Keep invalid drafts out of the record, including the settings preview.
  const [invalid, setInvalid] = useState<string>()
  const required = !!range || recorded > 0
  const message = range
    ? `Enter a whole number from ${range[0]} to ${range[1]}.`
    : recorded
      ? `Enter a whole number of ${recorded} or more to include the help recorded during play.`
      : 'Enter a whole number of zero or more, or leave this blank if unobserved.'
  return (
    <div>
      <label>
        {label}
        <input
          type="number"
          placeholder={required ? undefined : 'Unobserved'}
          min={range?.[0] ?? recorded}
          max={range?.[1] ?? Number.MAX_SAFE_INTEGER}
          step={1}
          required={required}
          value={invalid ?? value ?? ''}
          aria-invalid={invalid !== undefined}
          aria-describedby={invalid !== undefined || recorded > 0 ? id : undefined}
          // A partial number such as "-" has the same value as an empty
          // field. Observe input events even when React sees no value change.
          onInput={({ currentTarget: field }) => {
            if (!field.validity.valid || (field.value && !Number.isSafeInteger(field.valueAsNumber))) {
              return setInvalid(field.value)
            }
            setInvalid(undefined)
            set(field.value === '' ? null : field.valueAsNumber)
          }}
        />
      </label>
      {invalid !== undefined ? (
        <p id={id} role="alert">
          {message}
        </p>
      ) : recorded > 0 ? (
        <p id={id}>
          Minimum {recorded} from entries recorded during play. Include any extra help in the total.
        </p>
      ) : null}
    </div>
  )
}
export function Note({
  label,
  value,
  set,
}: {
  label: string
  value: string | null
  set: (value: string | null) => void
}) {
  return (
    <label>
      {label}
      <textarea rows={2} value={value ?? ''} onChange={(e) => set(e.target.value || null)} />
    </label>
  )
}
export function Action({
  children,
  job,
  disabled,
  validateCounts,
  success = 'Saved.',
  danger = false,
}: {
  children: ReactNode
  job: () => Promise<void>
  disabled?: boolean
  validateCounts?: boolean
  success?: string
  danger?: boolean
}) {
  const [state, setState] = useState({ busy: false, message: '', error: false })
  async function act(event: React.MouseEvent<HTMLButtonElement>) {
    if (validateCounts) {
      const field = event.currentTarget
        .closest('section')
        ?.querySelector<HTMLInputElement>('input[type=number][aria-invalid=true]')
      if (field) {
        const details = field.closest('details')
        if (details) details.open = true
        field.focus()
        setState({ busy: false, message: '', error: false })
        return
      }
    }
    setState({ busy: true, error: false, message: '' })
    try {
      await job()
      setState({ busy: false, error: false, message: success })
    } catch (error) {
      setState({
        busy: false,
        error: true,
        message: error instanceof Error ? error.message : 'Could not save. Please try again.',
      })
    }
  }
  return (
    <div>
      <button
        type="button"
        className={danger ? 'danger' : 'primary'}
        onClick={act}
        disabled={disabled || state.busy}
      >
        {children}
      </button>
      {state.message && <p role={state.error ? 'alert' : 'status'}>{state.message}</p>}
    </div>
  )
}
type Output = { content: string; file?: string; round_ids?: string[]; print?: boolean }
type Submission = Round['chatgpt_submission']
type PreviewProps = {
  restore_id?: string
  output: Output
  close: () => void
  reload: Props['reload']
}
export function Preview(props: PreviewProps) {
  const { content, file, print } = props.output
  // A warning and the result of a download apply only to the reviewed
  // output. A filename or character count alone can match a different file.
  const [review, setReview] = useState({ content, file, print, version: 0 })
  if (content !== review.content || file !== review.file || print !== review.print) {
    setReview({ content, file, print, version: review.version + 1 })
  }
  return <ReviewOutput key={review.version} {...props} />
}
function ReviewOutput({ output, close, reload, restore_id }: PreviewProps) {
  const { content, file, round_ids = [], print } = output
  const [accepted, accept] = useState(false)
  const warnings = sensitivePatterns(content)
  async function release() {
    if (print) {
      window.print()
      return
    }
    const submission: Submission = {
      status: file ? 'exported_file' : 'copied_by_parent',
      method: !file
        ? 'clipboard'
        : file.endsWith('.json')
          ? 'json_file'
          : file.endsWith('.md')
            ? 'markdown_file'
            : 'csv_file',
      submitted_by_parent: false,
    }
    if (file) {
      const a = document.createElement('a')
      const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
      a.href = url
      a.download = file
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } else {
      try {
        await navigator.clipboard.writeText(content)
      } catch {
        throw new Error('Clipboard access failed. Nothing was copied. Check your browser permissions.')
      }
    }
    if (round_ids.length) {
      try {
        await api('/api/parent/export', { restore_id, round_ids, submission })
        await reload()
      } catch {
        throw new Error('Output created, but the export history could not be confirmed. Reload to check.')
      }
    }
  }
  return (
    <section className="preview no-print stack">
      <h3>Review before {print ? 'printing' : file ? 'download' : 'copying'}</h3>
      <p>
        Check the original wording, names and notes. Keep the output private. Nothing is sent to ChatGPT.
      </p>
      {!!warnings.length && (
        <div role="alert">
          Possible {warnings.join(', ')}. The scan runs here and may miss details.
          <Check label="I have reviewed the warning and want to continue" value={accepted} set={accept} />
        </div>
      )}
      <pre tabIndex={0}>{content}</pre>
      <div className="row">
        <Action
          disabled={!!warnings.length && !accepted}
          job={release}
          success={
            print ? 'Print dialogue closed.' : file ? 'Download requested.' : 'Copied to the clipboard.'
          }
        >
          {print ? 'Print' : file ? 'Download' : 'Copy to clipboard'}
        </Action>
        <button onClick={close}>Cancel</button>
      </div>
    </section>
  )
}

export function Exports({
  restore_id,
  periods,
  reload,
  pseudonym,
  round,
  printText,
}: {
  restore_id?: string
  periods: Period[]
  reload: Props['reload']
  pseudonym: string
  round?: Round
  printText?: string
}) {
  const [output, set] = useState<Output | null>(null)
  const round_ids = [...new Set(periods.flatMap((p) => p.rounds.map((r) => r.round_id)))]
  function download(format: Format) {
    set({ content: exportRecords(periods, format, pseudonym), file: 'isle-records.' + format, round_ids })
  }
  return (
    <section className="no-print stack">
      <h3>Export saved records</h3>
      <p>
        Using the pseudonym {pseudonym}. File and clipboard actions create a private copy. Only you can
        share it.
      </p>
      <div className="row">
        {(['json', 'md', 'csv'] as const).map((format) => (
          <button key={format} onClick={() => download(format)}>
            {format === 'md' ? 'Markdown' : format.toUpperCase()}
          </button>
        ))}
        {round ? (
          <>
            {[false, true].map((withJSON) => (
              <button
                key={String(withJSON)}
                onClick={() => set({ content: copyForChatGPT(round, pseudonym, withJSON), round_ids })}
              >
                {withJSON ? 'Copy with JSON' : 'Copy for ChatGPT'}
              </button>
            ))}
          </>
        ) : (
          <>
            <button onClick={() => set({ content: exportRecords(periods, 'md', pseudonym), round_ids })}>
              Copy report
            </button>
            {printText && (
              <button onClick={() => set({ content: printText, print: true })}>Review for printing</button>
            )}
          </>
        )}
      </div>
      {output && (
        <Preview restore_id={restore_id} output={output} close={() => set(null)} reload={reload} />
      )}
      {round && (
        <details>
          <summary>Sharing history</summary>
          <Facts data={{ latest: round.chatgpt_submission, history: round.export_history }} />
          <Action
            success="Submission recorded."
            job={async () => {
              await api('/api/parent/export', {
                restore_id,
                round_ids,
                submission: {
                  status: 'parent_marked_submitted',
                  submitted_by_parent: true,
                  method: 'manual',
                },
              })
              await reload()
            }}
          >
            I submitted this to ChatGPT
          </Action>
        </details>
      )}
    </section>
  )
}
