import { z } from 'zod'
import { Failure, requireThat } from './access'
import { family } from './family'
import { validate } from './backup'
import { Store, type Profile, json } from './repository'

// An optional, dedicated private bucket per deployment. The prefix also
// supports provider lifecycle rules when the app isn't being used.
const prefix = 'isle/v1/'
const retention = z.union([z.literal(7), z.literal(30), z.literal(90)])
const idSchema = z.string().regex(/^(7|30|90)\/[a-f0-9-]{36}$/)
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
export async function sweep(bucket: R2Bucket, all = false) {
  const available: ReturnType<typeof metadata>[] = []
  let cursor: string | undefined
  do {
    const result = await bucket.list({
      prefix,
      cursor,
      include: ['customMetadata'],
    })
    const remove: string[] = []
    for (const obj of result.objects) {
      if (all || expired(obj)) remove.push(obj.key)
      else available.push(metadata(obj))
    }
    if (remove.length) await bucket.delete(remove)
    cursor = result.truncated ? result.cursor : undefined
  } while (cursor)
  return available.sort((a, b) => b.created.localeCompare(a.created))
}
export async function snapshots(
  bucket: R2Bucket | undefined,
  store: Store,
  p: Profile,
  path: string,
  verb: string,
  body: unknown,
) {
  requireThat(bucket, 404, 'Private online backups have not been enabled.')
  if (path === 'snapshots' && verb === 'GET') return sweep(bucket)
  requireThat(verb === 'POST', 405)
  if (path === 'snapshot') {
    const { days } = z.object({ days: retention, confirm: z.literal(true) }).parse(body)
    const file = validate(await family(store, p))
    const data = json(file)
    requireThat(
      new TextEncoder().encode(data).length < 24000000,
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
      // If the profile was concurrently changed or deleted, discard this upload.
      await store.same(p)
      return metadata(written)
    } catch (error) {
      await bucket.delete(key)
      throw error
    }
  }
  const { id } = z.object({ id: idSchema }).parse(body)
  const key = prefix + id
  if (path === 'delete-snapshot') {
    z.object({ confirm: z.literal(true) }).parse(body)
    await bucket.delete(key)
    return { ok: true }
  }
  if (path === 'read-snapshot') {
    const file = await bucket.get(key)
    requireThat(file, 404, 'No such backup.')
    if (expired(file)) {
      await bucket.delete(key)
      throw new Failure(410, 'The retention period has ended.')
    }
    return validate(await file.json())
  }
  throw new Failure(404, 'Unknown backup request.')
}
