import { z } from 'zod'
import { Failure, requireThat } from './access'
import { family } from './family'
import { restore, validate } from './backup'
import { Store, type Profile, json } from './repository'

// The deployment owns a dedicated private bucket. The prefix allows the
// provider to apply the retention limit while the app is not in use.
const prefix = 'isle/v1/'
const retention = z.union([z.literal(7), z.literal(30), z.literal(90)])
const idSchema = z
  .string()
  .regex(/^(7|30|90)\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
const maxBytes = 24_000_000
const disabled = 'Private online backups have not been enabled.'
const changed =
  'The family record has changed. Check the snapshot list and review the current record again.'
function metadata(row: R2Object) {
  const id = idSchema.parse(row.key.slice(prefix.length))
  const days = retention.parse(Number(id.split('/')[0]))
  const created = row.uploaded.toISOString()
  const version = row.customMetadata?.version
  return { id, days, created, version, size: row.size }
}
function expired(row: R2Object) {
  return row.uploaded.getTime() + metadata(row).days * 86400000 <= Date.now()
}
async function remove(bucket: R2Bucket, keys: string | string[]) {
  try {
    await bucket.delete(keys)
  } catch {
    throw new Failure(
      503,
      'Could not confirm removal of every private snapshot. Check the list and try again. The current family record has been kept.',
    )
  }
}
export async function sweep(bucket: R2Bucket, all = false) {
  const available: ReturnType<typeof metadata>[] = []
  let cursor: string | undefined
  do {
    const result = await bucket
      .list({
        prefix,
        cursor,
        include: ['customMetadata'],
      })
      .catch(() => {
        throw new Failure(
          503,
          'Could not list private snapshots. No family data has been removed from D1. Please retry.',
        )
      })
    const discard: string[] = []
    for (const obj of result.objects) {
      if (!idSchema.safeParse(obj.key.slice(prefix.length)).success) continue
      if (all || expired(obj)) discard.push(obj.key)
      else available.push(metadata(obj))
    }
    if (discard.length) await remove(bucket, discard)
    cursor = result.truncated ? result.cursor : undefined
  } while (cursor)
  return available.sort((a, b) => b.created.localeCompare(a.created))
}
async function read(bucket: R2Bucket, id: string, etag?: string) {
  const key = prefix + idSchema.parse(id)
  const file = await bucket.get(key)
  requireThat(file, 404, 'No such backup. Refresh the snapshot list.')
  if (expired(file)) {
    await file.body.cancel()
    await remove(bucket, key)
    throw new Failure(410, 'The retention period has ended.')
  }
  if (file.size >= maxBytes || (etag && file.etag !== etag)) {
    await file.body.cancel()
    throw new Failure(409, 'The stored copy has changed or is too large. Please review it again.')
  }
  const backup = await file.json().catch(() => {
    throw new Failure(400, 'The snapshot is unreadable. The current record is unchanged.')
  })
  return { backup, etag: file.etag }
}

// A review in an open tab is not permission to restore a snapshot after
// deletion, expiry, replacement or a change on another device.
export async function restoreSnapshot(
  bucket: R2Bucket | undefined,
  store: Store,
  p: Profile | null,
  body: unknown,
) {
  requireThat(bucket, 404, disabled)
  requireThat(p, 409, 'Parent setup is required.')
  const { backup: ref, confirm } = z
    .object({
      backup: z.strictObject({ snapshot_id: idSchema, etag: z.string().min(1), review: z.string().min(1) }),
      confirm: z.boolean(),
    })
    .parse(body)
  requireThat(ref.review === p.version, 409, changed)
  const { backup } = await read(bucket, ref.snapshot_id, ref.etag)
  return restore(store, p, { backup, confirm, review: ref.review })
}
export async function snapshots(
  bucket: R2Bucket | undefined,
  store: Store,
  p: Profile,
  path: string,
  verb: string,
  body: unknown,
) {
  requireThat(bucket, 404, disabled)
  if (path === 'snapshots' && verb === 'GET') return sweep(bucket)
  if (path === 'snapshot-preview' && verb === 'GET') {
    return { backup: validate(await family(store, p)), review: p.version }
  }
  requireThat(verb === 'POST', 405)
  if (path === 'snapshot') {
    const { days, review } = z
      .strictObject({ days: retention, confirm: z.literal(true), review: z.string().min(1) })
      .parse(body)
    requireThat(review === p.version, 409, changed)
    const file = validate(await family(store, p))
    const data = json(file)
    requireThat(
      new TextEncoder().encode(data).length < maxBytes,
      413,
      'This backup exceeds the online restore size limit.',
    )
    const key = prefix + days + '/' + crypto.randomUUID()
    try {
      const written = await bucket.put(key, data, {
        customMetadata: { version: file.version },
        httpMetadata: {
          contentType: 'application/json',
          cacheControl: 'private, no-store',
        },
      })
      requireThat(written, 503, 'Backup not confirmed.')
      const receipt = metadata(written)
      // Consume this revision atomically. A competing upload or a concurrent
      // delete-all cannot commit under the same revision. A lost response can
      // be checked in the list without duplicating the reviewed file.
      await store.run(p, [])
      return receipt
    } catch (error) {
      try {
        await bucket.delete(key)
      } catch {
        throw new Failure(
          503,
          'Upload and cleanup could not be confirmed. Check the snapshot list before trying again.',
        )
      }
      if (error instanceof Failure && error.status === 409) throw new Failure(409, changed)
      throw new Failure(503, 'The snapshot could not be saved. Review the record and try again.')
    }
  }
  const { id } = z.object({ id: idSchema }).parse(body)
  if (path === 'delete-snapshot') {
    z.object({ confirm: z.literal(true) }).parse(body)
    await remove(bucket, prefix + id)
    return { ok: true }
  }
  if (path === 'read-snapshot') {
    const { backup, etag } = await read(bucket, id)
    return { backup: validate(backup), reference: { snapshot_id: id, etag, review: p.version } }
  }
  throw new Failure(404, 'Unknown backup request.')
}
