import { Snapshots } from './Snapshots'
import { useLayoutEffect, useRef, useState, lazy, Suspense } from 'react'
import {
  BookOpen,
  ChartColumn,
  Cloud,
  Compass,
  FileText,
  FolderOpen,
  Lock,
  Settings,
  Shell,
} from 'lucide-react'
import { Action, Check, Count, Facts, Preview, useSettingsSave, type Props } from './Controls'
import { api } from '../api'
import { CAUTION, type Genre, type Mode, type Level } from '../domain/types'
import { supportFor } from './adaptation'

import { Review, Paper } from './Review'
import { Reports } from './Reports'
import { deletionNotice, prettyJSON } from './exports'
import milestones from '../content/milestones.json'
import cosmetics from '../content/cosmetics.json'
import './parent.css'

const Prompts = lazy(() => import('./Prompts').then((m) => ({ default: m.Prompts })))

const tabs = [
  ['Rounds', BookOpen],
  ['Learning Process', ChartColumn],
  ['Adventure Engagement', Compass],
  ['Reports', FileText],
  ['Paper', FolderOpen],
  ['Prompts', Shell],
  ['Settings', Settings],
  ['Family data', Cloud],
] as const

export function Parent({ family, reload, exit }: Props & { exit: () => void }) {
  const [tab, choose] = useState<string>('Rounds')
  const [id, select] = useState('')
  const [confirmed, setConfirmed] = useState('')
  const copy = family.restore_id ?? family.profile_id
  const reviewKey = (revision: number) => [copy, id, revision].join(':')
  const round = family.rounds.find((r) => r.round_id === id)
  const tools = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    // On first unlock this module may finish loading after the page focus effect.
    if (document.activeElement === document.body) tools.current?.querySelector('h1')?.focus()
  }, [])
  const lastReview = useRef<string | undefined>(undefined)
  const reviewing = tab === 'Rounds' ? round?.round_id : undefined
  useLayoutEffect(() => {
    const previous = lastReview.current
    lastReview.current = reviewing
    if (!previous || reviewing || tab !== 'Rounds' || !tools.current) return
    // The history buttons remount after review. A deleted round has no button to return to.
    const entry = tools.current.querySelector<HTMLButtonElement>(`button[data-round-id="${previous}"]`)
    const target = entry ?? tools.current.querySelector('h2')
    target?.focus()
  }, [reviewing, tab])
  const props = { family, reload }
  const open = (id: string) => {
    setConfirmed('')
    select(id)
    choose('Rounds')
    window.scrollTo(0, 0)
  }
  return (
    <main className="parent stack" ref={tools}>
      <header className="row">
        <h1 tabIndex={-1}>Parent Mode</h1>
        <button onClick={exit}>
          <Lock size={17} />
          Lock and exit
        </button>
      </header>
      <small className="no-print">
        Parent Mode locks after 30 minutes or when family sign-in expires, whichever comes first. Save
        changes before leaving this page.
      </small>
      <nav aria-label="Parent tools">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => {
              choose(name)
              select('')
            }}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}
      </nav>
      {!family.settings.bank_reviewed && tab !== 'Prompts' && (
        <p className="notice no-print">
          The built-in topics are waiting for your review.{' '}
          <button onClick={() => choose('Prompts')}>Review prompts</button>
        </p>
      )}
      {family.settings.backup_reminder && tab !== 'Family data' && (
        <p className="no-print">Remember to save a private backup in Family data.</p>
      )}
      {tab === 'Rounds' && round ? (
        <Review
          key={reviewKey(round.revision)}
          {...props}
          round={round}
          back={() => select('')}
          saved={confirmed === reviewKey(round.revision)}
          onSaved={() => setConfirmed(reviewKey(round.revision + 1))}
        />
      ) : tab === 'Settings' ? (
        <Preferences key={copy} {...props} />
      ) : tab === 'Family data' ? (
        <Data {...props} exit={exit} />
      ) : tab === 'Prompts' ? (
        <Suspense fallback={<p role="status">Opening topics…</p>}>
          <Prompts key={copy} {...props} />
        </Suspense>
      ) : tab === 'Paper' ? (
        <Paper key={copy} {...props} />
      ) : (
        <Reports key={tab + copy} {...props} panel={tab} open={open} />
      )}
    </main>
  )
}

function Preferences({ family, reload }: Props) {
  const [s, set] = useState(family.settings)
  const saveSettings = useSettingsSave({ family, reload })
  function toggle(key: keyof typeof s, label: string) {
    return <Check label={label} value={!!s[key]} set={(v) => set({ ...s, [key]: v })} />
  }
  const pairs: [Genre, Mode][] = [
    ['story', 'idea_basket'],
    ['story', 'context_bridge'],
    ['story', 'change_lab'],
    ['opinion', 'idea_basket'],
    ['description', 'idea_basket'],
  ]
  return (
    <div className="stack">
      <section className="card stack">
        <h2>Profile and privacy</h2>
        <div className="fields">
          <label>
            Private display name (optional)
            <input
              value={s.display_name}
              maxLength={80}
              onChange={(e) => set({ ...s, display_name: e.target.value })}
            />
          </label>
          <label>
            Export pseudonym
            <input
              value={s.pseudonym}
              maxLength={80}
              onChange={(e) => set({ ...s, pseudonym: e.target.value })}
            />
          </label>
        </div>
        <p>
          Confirmed actions, exact wording and notes are saved to your private Cloudflare database. Keep
          names and contact details out of topics and observations. Use Family data for deletion or
          recovery.
        </p>
        {toggle('backup_reminder', 'Show a backup reminder here in Parent Mode')}
        {toggle('timing_enabled', 'Record passive timing for research notes')}
        <p>
          Off by default. With consent, new rounds can record pauses, time to first idea and time to choose.
          Withdraw by clearing the box and saving. Earlier records stay as entered. These private notes
          never change play or support.
        </p>
      </section>
      <section className="card stack">
        <h2>Island and motion</h2>
        {toggle(
          'reward_system_enabled',
          'Record Explorer Visits and show rewards. Switching off keeps the existing island.',
        )}
        {toggle('island_visible', 'Show island navigation')}
        {!s.island_visible && toggle('record_hidden', 'Keep recording progress while the island is hidden')}
        {toggle(
          'reward_notifications_enabled',
          'Offer reveals after play. When off, changes happen quietly.',
        )}
        {toggle('reduced_motion', 'Reduce motion everywhere')}
        {toggle('animations_enabled', 'Allow gentle island motion when reduced motion is off')}
      </section>
      <section className="card stack">
        <h2>Starting support</h2>
        {toggle('transfer_enabled', 'Offer New Adventure with unseen prompts')}
        {toggle('transfer_lower', 'Allow one step less support for unseen prompts when appropriate')}
        {toggle('paper_enabled', 'Offer writing on paper after selection')}
        <Count
          label="Topic access difficulties before increasing support (2–20)"
          range={[2, 20]}
          value={s.inaccessible_threshold}
          set={(v) => set({ ...s, inaccessible_threshold: v ?? 2 })}
        />
        <p>
          0 prompt alone · 1 strategy card · 2 operator · 3 full question. Only assessed observations inform
          future automatic support. Help is always available.
        </p>
        <div className="fields">
          {pairs.map(([genre, mode]) => {
            const key = genre + ':' + mode
            const result = supportFor(
              [...family.rounds].reverse(),
              genre,
              mode,
              s.overrides[key],
              s.inaccessible_threshold,
            )
            return (
              <label key={key}>
                {genre} · {mode.replaceAll('_', ' ')}
                <select
                  value={s.overrides[key] ?? ''}
                  onChange={(e) => {
                    const overrides = { ...s.overrides }
                    if (e.target.value === '') delete overrides[key]
                    else overrides[key] = Number(e.target.value) as Level
                    set({ ...s, overrides })
                  }}
                >
                  <option value="">Automatic</option>
                  {[0, 1, 2, 3].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <small>
                  {result.level} · {result.reason}
                </small>
              </label>
            )
          })}
        </div>
        <Action validateCounts disabled={!s.pseudonym.trim()} job={() => saveSettings({ settings: s })}>
          Save all settings
        </Action>
      </section>
      <Island family={family} reload={reload} />
    </div>
  )
}

function Island({ family, reload }: Props) {
  const [show, set] = useState(false)
  return (
    <section className="card stack">
      <h2>Saved island</h2>
      <p>{CAUTION}</p>
      <Facts
        data={{ ...family.adventure, rules: milestones.reward_rules_version, catalogue: cosmetics.version }}
      />
      <details>
        <summary>Milestones and visit thresholds</summary>
        {milestones.milestones.map((m) => (
          <p key={m.id}>
            {m.eligible_visit_threshold} · {m.name}
          </p>
        ))}
      </details>
      <details>
        <summary>Event history ({family.events.length})</summary>
        <button onClick={() => set(true)}>Review reward export</button>
        {show && (
          <Preview
            output={{
              file: 'island-events.json',
              content: prettyJSON({
                pseudonym: family.settings.pseudonym,
                interpretation_caution: CAUTION,
                events: family.events,
              }),
            }}
            close={() => set(false)}
            reload={reload}
          />
        )}
        {family.events.map((e) => (
          <details key={e.reward_event_id}>
            <summary>
              {e.occurred_at} · {e.event_key}
            </summary>
            <Facts data={e} />
          </details>
        ))}
      </details>
      <details>
        <summary>Reset decorations</summary>
        <p>Clear chosen decorations separately from learning records.</p>
        <Action
          danger
          job={async () => {
            await api('/api/parent/reset-cosmetics', { restore_id: family.restore_id })
            await reload()
          }}
        >
          Confirm decoration reset
        </Action>
      </details>
    </section>
  )
}

type RestoreReview = { rounds: number; events: number; review: string | null }

function Data({ family, reload, exit }: Props & { exit: () => void }) {
  const [backup, setBackup] = useState<{ copy: string; content: string }>()
  const [file, select] = useState<File>()
  const [restore, set] = useState<RestoreReview & { backup: unknown }>()
  const selection = useRef(0)
  const [confirm, check] = useState(false)
  // Keep the chosen file available for another review, but never carry
  // consent to delete one profile into its restored replacement.
  const copy = family.restore_id ?? family.profile_id
  const [deletion, setDeletion] = useState<string>()
  const remove = deletion === copy
  const agree = (checked: boolean) => setDeletion(checked ? copy : undefined)
  async function validate(backup: unknown) {
    const current = ++selection.current
    set(undefined)
    check(false)
    const counts = await api<RestoreReview>('/api/parent/restore', {
      backup,
      confirm: false,
    })
    if (selection.current === current) set({ ...counts, backup })
  }
  return (
    <>
      <section className="card stack">
        <h2>Private backup</h2>
        <p>
          Includes the full family record and private profile. Keep a copy in a location you control. No
          automatic uploads.
        </p>
        <Action
          job={async () => {
            setBackup(undefined)
            setBackup({ copy, content: prettyJSON(await api('/api/parent/backup')) })
          }}
          success=""
        >
          Prepare backup
        </Action>
        {backup?.copy === copy && (
          <Preview
            output={{ content: backup.content, file: 'isle-backup.json' }}
            close={() => setBackup(undefined)}
            reload={reload}
          />
        )}
      </section>
      {(family as Props['family'] & { r2?: boolean }).r2 && (
        <Snapshots key={copy} reload={reload} validate={validate} />
      )}
      <section className="card stack">
        <h2>Restore a family backup</h2>
        <p>
          Choose your own JSON backup. Validation sends it to this private Worker. The existing profile
          stays in place until you confirm.
        </p>
        <label>
          Backup file
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              selection.current++
              select(e.target.files?.[0])
              set(undefined)
              check(false)
            }}
          />
        </label>
        {file && (
          <Action
            job={async () => {
              const current = selection.current
              const contents = await file.text()
              if (current === selection.current) await validate(JSON.parse(contents))
            }}
            success=""
          >
            Validate and review
          </Action>
        )}
        {restore && (
          <>
            <p>
              {restore.rounds} rounds and {restore.events} events will replace the current family records.{' '}
              {deletionNotice}
            </p>
            <Check
              label="Replace this profile, including its island and settings"
              value={confirm}
              set={check}
            />
            <Action
              disabled={!confirm}
              danger
              job={async () => {
                await api('/api/parent/restore', {
                  backup: restore.backup,
                  review: restore.review,
                  confirm: true,
                })
                selection.current++
                setBackup(undefined)
                set(undefined)
                await reload()
              }}
            >
              Confirm restore
            </Action>
          </>
        )}
      </section>
      <section className="card stack">
        <h2>Delete all family data</h2>
        <p>
          Removes the profile, observations, prompts, seen topics, rounds, island, settings and all saved
          decorations. {deletionNotice}
        </p>
        <Check label="I understand this removes the entire family record" value={remove} set={agree} />
        {remove && (
          <div className="row">
            <button onClick={() => agree(false)}>Cancel</button>
            <Action
              danger
              job={async () => {
                await api('/api/parent/delete-all', { confirm: true, restore_id: family.restore_id })
                exit()
              }}
            >
              Confirm permanent deletion
            </Action>
          </div>
        )}
      </section>
    </>
  )
}
