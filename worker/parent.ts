import { z } from 'zod'
import { roundSchema, settingsSchema, updateRound } from '../src/domain/types'
import { initialAdventure, rebuild, resetChoices } from '../src/adventure'
import { family } from './family'
import { Store, type Profile, conflict, paperSchema, json, restoreId, sameRestore } from './repository'
import { digest, Failure, requireThat } from './access'

// Match the actual settings the parent saw, even when a child has saved
// another round since then. Store.run also guards the read-to-write interval.
function settingsRevision(p: Profile) {
  return digest(json([p.id, p.settings]))
}
const revision = z.string().optional()
const editSettings = z.union([
  z.strictObject({
    restore_id: z.uuid().optional(),
    settings_revision: revision,
    settings: settingsSchema,
  }),
  z.strictObject({
    restore_id: z.uuid().optional(),
    settings_revision: revision,
    bank_reviewed: z.boolean(),
  }),
])

async function savePaper(store: Store, p: Profile, input: unknown) {
  const paper = paperSchema.parse(input)
  async function alreadySaved() {
    // Older clients have no request ID. Identical observations can be separate attempts.
    if (!paper.observation_id) return false
    const record = await store
      .query(
        "SELECT record FROM paper WHERE profile=? AND json_extract(record,'$.observation_id')=? COLLATE NOCASE",
        p.id,
        paper.observation_id,
      )
      .first<string>('record')
    if (!record) return false
    const saved = paperSchema.parse(JSON.parse(record))
    requireThat(
      json({ ...saved, observation_id: paper.observation_id }) === json(paper),
      409,
      'A different paper observation is already saved with this ID. Review the saved copy before trying again.',
    )
    return true
  }
  if (await alreadySaved()) return
  try {
    await store.run(p, store.bulk(p.id, 'paper', [paper]))
  } catch (error) {
    // A concurrent submit can pass the first read but lose the profile version guard.
    if (error instanceof Failure && error.status === 409 && (await alreadySaved())) return
    throw error
  }
}

async function observe(store: Store, p: Profile, input: unknown) {
  const { round: r } = z.object({ round: roundSchema }).parse(input)
  const saved = await store.round(p.id, r.round_id)
  conflict(saved && r.profile_id === p.id && saved.revision === r.revision)
  saved.observation = r.observation
  saved.parent_observation = r.parent_observation
  saved.optional_offline_writing = r.optional_offline_writing
  saved.parent_semantic_duplicate_groups = r.parent_semantic_duplicate_groups
  saved.reward_context.continued_voluntarily_after_reward =
    r.reward_context.continued_voluntarily_after_reward
  saved.reward_context.reward_related_parent_observation =
    r.reward_context.reward_related_parent_observation
  saved.assistance.adult_content_ideas_given = r.assistance.adult_content_ideas_given
  saved.assistance.adult_strategy_reminders = r.assistance.adult_strategy_reminders
  if (saved.transfer_metrics && r.transfer_metrics) {
    saved.transfer_metrics.attempted = r.transfer_metrics.attempted
    saved.transfer_metrics.completed_without_adult_content_help =
      r.transfer_metrics.completed_without_adult_content_help
  }
  saved.timing.notes = r.timing.notes
  saved.timing.first_idea_latency_valid = r.timing.first_idea_latency_valid
  saved.selection.choice_latency_valid = r.selection.choice_latency_valid
  saved.revision++
  await store.run(p, [store.save(updateRound(saved))])
}
async function remove(store: Store, p: Profile, input: unknown) {
  const { round_id, revision, mode } = z
    .object({
      round_id: z.uuid(),
      revision: roundSchema.shape.revision.optional(),
      mode: z.enum(['keep', 'remove', 'rewind']),
      confirm: z.literal(true),
    })
    .parse(input)
  // Give older tabs without a revision the same recovery path as a stale review.
  requireThat(
    sameRestore(p, input) &&
      revision !== undefined &&
      (await store.round(p.id, round_id))?.revision === revision,
    409,
    'This round changed on another device or this tab is out of date. Nothing was deleted. Reopen Parent Mode and review the latest saved copy before deleting.',
  )
  const ops = [
    store.query('DELETE FROM rounds WHERE id=? AND profile=?', round_id, p.id),
    store.query('INSERT INTO deleted VALUES(?,?)', round_id, p.id),
  ]
  if (mode !== 'keep') {
    const remaining = (await store.events(p.id)).filter((e) => e.round_id !== round_id)
    p.adventure = rebuild(p.adventure, remaining, mode === 'remove')
    ops.push(
      store.query('DELETE FROM reward_events WHERE round_id=? AND profile=?', round_id, p.id),
      store.update(p),
    )
  }
  await store.run(p, ops)
}

export async function management(
  store: Store,
  verb: string,
  path: string,
  body: unknown,
  params: URLSearchParams,
  bucket?: R2Bucket,
) {
  const p = await store.profile()
  if (path === 'setup' && verb === 'POST') {
    const { settings } = z.object({ consent: z.literal(true), settings: settingsSchema }).parse(body)
    conflict(!p)
    const id = crypto.randomUUID()
    await store.run(null, [
      store.create(id, settings, {
        ...initialAdventure(id),
        reward_system_enabled: settings.reward_system_enabled,
      }),
    ])
    return { ok: true }
  }
  if (path === 'restore' && verb === 'POST') {
    if (z.object({ backup: z.object({ snapshot_id: z.string() }) }).safeParse(body).success)
      return (await import('./r2')).restoreSnapshot(bucket, store, p, body)
    return (await import('./backup')).restore(store, p, body)
  }
  requireThat(p, 409, 'Parent setup is required.')
  if (['snapshot', 'snapshots', 'snapshot-preview', 'delete-snapshot', 'read-snapshot'].includes(path))
    return (await import('./r2')).snapshots(bucket, store, p, path, verb, body)
  if (path === 'backup' && verb === 'GET') return family(store, p)
  if (path === 'family' && verb === 'GET')
    return {
      ...(await family(
        store,
        p,
        z.coerce
          .number()
          .int()
          .nonnegative()
          .parse(params.get('page') ?? 0),
      )),
      restore_id: restoreId(p),
      settings_revision: await settingsRevision(p),
      r2: !!bucket,
    }
  requireThat(verb === 'POST', 404, 'Unknown API route.')
  // Single-round deletion has its own recovery message. Snapshot and file
  // replacement already compare the full profile version from validation.
  if (path !== 'delete') conflict(sameRestore(p, body))
  switch (path) {
    case 'settings': {
      const edit = editSettings.parse(body)
      requireThat(
        edit.settings_revision === (await settingsRevision(p)),
        409,
        'Settings changed on another device or this tab is out of date. Your changes were not saved. Keep this tab open to compare, then reopen Parent Mode in a fresh tab.',
      )
      if ('bank_reviewed' in edit) {
        p.settings.bank_reviewed = edit.bank_reviewed
      } else {
        requireThat(
          p.settings.bank_reviewed === edit.settings.bank_reviewed,
          409,
          'Review the built-in topics in Prompts before changing their approval.',
        )
        p.settings = edit.settings
        p.adventure.reward_system_enabled = edit.settings.reward_system_enabled
      }
      await store.run(p, [store.update(p)])
      return { ok: true, settings_revision: await settingsRevision(p) }
    }
    case 'observe':
      await observe(store, p, body)
      break
    case 'export': {
      const { round_ids, submission } = z
        .object({
          round_ids: z.array(z.uuid()).min(1),
          submission: roundSchema.shape.chatgpt_submission,
        })
        .parse(body)
      requireThat(
        submission.submitted_by_parent === (submission.status === 'parent_marked_submitted') &&
          submission.status !== 'not_submitted',
      )
      const ids = new Set(round_ids)
      const found = await store
        .query(
          'SELECT count(*) AS amount FROM rounds WHERE profile=? AND id IN (SELECT value FROM json_each(?))',
          p.id,
          json(round_ids),
        )
        .first<number>('amount')
      conflict(found === ids.size)
      // Keep prior submission confirmations and originals, even if copied again.
      await store.run(p, [
        store.query(
          `UPDATE rounds SET record=json_set(record,
 '$.export_history[#]',json(?),'$.chatgpt_submission',json(?))
 WHERE profile=? AND id IN (SELECT value FROM json_each(?))`,
          json(submission),
          json(submission),
          p.id,
          json(round_ids),
        ),
      ])
      break
    }
    case 'prompts': {
      const { promptSchema } = await import('../src/content/prompts')
      const { checkPrompts } = await import('./backup')
      const { prompts } = z.object({ prompts: z.array(promptSchema).min(1) }).parse(body)
      checkPrompts([...(await store.prompts(p.id)), ...prompts])
      await store.run(p, store.bulk(p.id, 'prompts', prompts))
      break
    }
    case 'paper':
      await savePaper(store, p, body)
      break
    case 'reset-cosmetics': {
      p.adventure = resetChoices(p.adventure)
      // Reset the current selections without changing learning history.
      p.adventure.last_committed_reward_event_id = await store
        .query(
          "SELECT id FROM reward_events WHERE profile=? AND kind!='cosmetic_selected' ORDER BY rowid DESC LIMIT 1",
          p.id,
        )
        .first<string>('id')
      await store.run(p, [
        store.update(p),
        store.query("DELETE FROM reward_events WHERE profile=? AND kind='cosmetic_selected'", p.id),
        // One bound statement even when more than 50 rounds have choices.
        store.query(
          `UPDATE rounds SET record=json_set(record,
          '$.reward_context.reward_event_ids',
          json((SELECT json_group_array(value)
            FROM json_each(rounds.record,'$.reward_context.reward_event_ids')
            WHERE substr(value,1,18)!='cosmetic_selected:')),
          '$.reward_context.cosmetic_choice_selected',NULL)
          WHERE profile=? AND json_extract(record,'$.reward_context.cosmetic_choice_selected') IS NOT NULL`,
          p.id,
        ),
      ])
      break
    }
    case 'delete':
      await remove(store, p, body)
      break
    case 'delete-all': {
      z.object({ confirm: z.literal(true) }).parse(body)
      if (bucket) await (await import('./r2')).sweep(bucket, true)
      try {
        await store.run(p, [
          store.query('DELETE FROM profiles WHERE id=?', p.id),
          store.db.prepare('DELETE FROM adult_sessions'),
        ])
      } catch (error) {
        if (!bucket) throw error
        throw new Failure(
          error instanceof Failure ? error.status : 503,
          'Private snapshots may already have been removed. The family database deletion could not be confirmed. Check the saved record and snapshot list before trying again.',
        )
      }
      break
    }
    default:
      throw new Failure(404, 'Unknown API route.')
  }
  return { ok: true }
}
