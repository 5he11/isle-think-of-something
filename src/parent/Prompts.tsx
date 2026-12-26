import { useState } from 'react'
import { api } from '../api'
import { bank, promptSchema, type Prompt } from '../content/prompts'
import { Action, Check, Facts, type Props } from './Controls'
import { prettyJSON } from './exports'

function nextVersion(version: string) {
  const [major, minor, patch] = version.split('.')
  return [major, minor, Number(patch) + 1].join('.')
}
function draft(): Prompt {
  return {
    ...bank[0],
    prompt_id: 'family_' + crypto.randomUUID(),
    author_source: 'parent',
    tags: ['family'],
    prompt_text: '',
    review_status: 'pending',
  }
}
export function checkImport(rows: unknown, existing: Prompt[]) {
  const latest = new Map(existing.map((p) => [p.prompt_id, p]))
  const errors: string[] = [],
    prompts: Prompt[] = []
  const ids = new Set(bank.map((p) => p.prompt_id))
  if (!Array.isArray(rows) || !rows.length)
    return { errors: ['Provide a non-empty array of prompts.'], prompts }
  rows.forEach((row, i) => {
    const parsed = promptSchema.safeParse(row)
    if (!parsed.success) {
      errors.push(
        'Row ' +
          (i + 1) +
          ' · ' +
          parsed.error.issues.map((x) => x.path.join('.') + ' ' + x.message).join(', '),
      )
      return
    }
    const p = parsed.data,
      prior = latest.get(p.prompt_id)
    if (
      ids.has(p.prompt_id) ||
      (prior &&
        (nextVersion(prior.prompt_version) !== p.prompt_version ||
          p.training_or_probe !== prior.training_or_probe))
    )
      errors.push('Row ' + (i + 1) + ' · Conflicting ID, version or pool')
    else prompts.push(p)
    ids.add(p.prompt_id)
  })
  return { prompts, errors }
}

export function Prompts({ family, reload }: Props) {
  const { settings, prompts } = family
  const [review, setReview] = useState(settings.bank_reviewed)
  const [drafts, edit] = useState('')
  const [consent, set] = useState(false)
  const [genre, filter] = useState('story')
  const [topic, setTopic] = useState<Prompt | null>(() => draft())
  function updateTopic(update: Partial<Prompt>) {
    if (topic) change({ ...topic, ...update })
  }
  const latest = [...new Map(prompts.map((p) => [p.prompt_id, p])).values()]
  let rows: unknown
  try {
    rows = topic ? [topic] : JSON.parse(drafts)
  } catch {
    rows = null
  }
  const { errors, prompts: valid } = checkImport(rows, prompts)
  const change = (data: Prompt | null) => {
    set(false)
    setTopic(data)
  }
  return (
    <>
      <section className="card stack">
        <h2>Built-in topics</h2>
        <p>
          Read the three sets for age suitability, emotional safety, repeated topics and any knowledge needed.
          Reserved topics must stay unseen by the child.
        </p>
        <div className="row">
          {['story', 'opinion', 'description'].map((g) => (
            <button key={g} aria-pressed={g === genre} onClick={() => filter(g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="bank">
          {bank
            .filter((p) => p.genre === genre)
            .map((p) => (
              <details key={p.prompt_id}>
                <summary>
                  {p.prompt_text} · {p.training_or_probe}
                </summary>
                <Facts data={p} />
              </details>
            ))}
        </div>
        <Check
          label="I have reviewed and approve all 300 topics for this child"
          value={review}
          set={setReview}
        />
        <Action
          job={async () => {
            await api('/api/parent/settings', { settings: { ...settings, bank_reviewed: review } })
            await reload()
          }}
        >
          Save bank review
        </Action>
      </section>
      <section className="card stack">
        <h2>Family topics</h2>
        <p>
          Keep wording open and gentle. Support an observer or character. Avoid personal information, forced
          experiences, danger and pressure.
        </p>
        {latest.map((p) => (
          <div key={p.prompt_id} className="row">
            <span>
              {p.prompt_text} · {p.review_status} · {p.prompt_version}
            </span>
            {(['pending', 'disabled'] as const).map((status) => (
              <button
                key={status}
                onClick={() => {
                  change({ ...p, prompt_version: nextVersion(p.prompt_version), review_status: status })
                }}
              >
                {status === 'pending' ? 'Edit' : 'Prepare to disable'}
              </button>
            ))}
          </div>
        ))}
        <div className="row">
          <button
            onClick={() => {
              change(draft())
            }}
          >
            New topic
          </button>
          <button
            onClick={() => {
              if (topic) {
                edit(prettyJSON([topic]))
                change(null)
              }
            }}
          >
            Edit metadata or import JSON
          </button>
        </div>
        {topic ? (
          <>
            <label>
              Topic wording
              <textarea
                maxLength={360}
                value={topic.prompt_text}
                onChange={(e) => updateTopic({ prompt_text: e.target.value })}
              />
            </label>
            <div className="fields">
              <label>
                Genre
                <select
                  value={topic.genre}
                  onChange={(e) => {
                    const genre = e.target.value as Prompt['genre']
                    updateTopic({
                      genre,
                      mode_compatibility:
                        genre === 'story' ? ['idea_basket', 'context_bridge', 'change_lab'] : ['idea_basket'],
                      hypothetical_distance_default:
                        genre === 'story' ? 'third_person_character' : 'not_applicable',
                    })
                  }}
                >
                  <option value="story">Story</option>
                  <option value="opinion">Opinion</option>
                  <option value="description">Description</option>
                </select>
              </label>
              <label>
                Pool
                <select
                  disabled={latest.some((p) => p.prompt_id === topic.prompt_id)}
                  value={topic.training_or_probe}
                  onChange={(e) =>
                    updateTopic({ training_or_probe: e.target.value as Prompt['training_or_probe'] })
                  }
                >
                  <option value="training">Training</option>
                  <option value="measured">Measured</option>
                  <option value="transfer_probe">Reserved for unseen play</option>
                </select>
              </label>
              <label>
                Knowledge needed
                <select
                  value={topic.knowledge_requirement}
                  onChange={(e) =>
                    updateTopic({ knowledge_requirement: e.target.value as Prompt['knowledge_requirement'] })
                  }
                >
                  <option value="everyday">Everyday</option>
                  <option value="imaginative">Imaginative</option>
                  <option value="specialist">Specialist</option>
                </select>
              </label>
              <label>
                Source
                <input
                  value={topic.author_source}
                  onChange={(e) => updateTopic({ author_source: e.target.value })}
                />
              </label>
              <label>
                Tags separated by commas
                <input
                  value={topic.tags.join(',')}
                  onChange={(e) => updateTopic({ tags: e.target.value.split(',') })}
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <label>
              Collection file
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file) {
                    set(false)
                    edit(await file.text())
                  }
                }}
              />
            </label>
            <label>
              JSON collection with metadata
              <textarea
                rows={12}
                value={drafts}
                onChange={(e) => {
                  edit(e.target.value)
                  set(false)
                }}
              />
            </label>
          </>
        )}
        {topic?.prompt_text !== '' &&
          errors.map((error) => (
            <p role="alert" key={error}>
              {error}
            </p>
          ))}
        {valid.map((p) => (
          <details key={p.prompt_id}>
            <summary>
              {p.prompt_text} · {p.review_status}
            </summary>
            <Facts data={p} />
          </details>
        ))}
        <Check
          label="I have reviewed the wording and metadata. Approve all listed topics except those marked disabled."
          value={consent}
          set={set}
        />
        <Action
          disabled={!!errors.length || (!consent && valid.some((p) => p.review_status === 'approved'))}
          job={async () => {
            await api('/api/parent/prompts', {
              prompts: valid.map((p) => ({
                ...p,
                review_status: p.review_status === 'disabled' ? 'disabled' : consent ? 'approved' : 'pending',
              })),
            })
            await reload()
            change(draft())
          }}
        >
          {consent ? 'Save reviewed collection' : 'Save pending or disabled versions'}
        </Action>
      </section>
    </>
  )
}
