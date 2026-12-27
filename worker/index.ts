import { z } from 'zod'
import { identity, Failure, requireThat, adult, login, type Env } from './access'
import { Store, conflict, sameRestore } from './repository'
import { checkpoint, decorate, reveal, game, reserve } from './child'

const apiHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
async function handle(request: Request, env: Env) {
  const { subject, expires } = await identity(request, env)
  const url = new URL(request.url)
  if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
    const asset = await env.ASSETS.fetch(request)
    const reply = new Response(asset.body, asset)
    if (!import.meta.env?.DEV || subject !== 'local-test')
      reply.headers.set(
        'Content-Security-Policy',
        "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
      )
    // Revalidate non-versioned assets before reusing them after an update.
    // Every request still passes through Access and the identity check above.
    reply.headers.set(
      'Cache-Control',
      url.pathname.startsWith('/assets/') &&
        !asset.headers.get('Content-Type')?.includes('text/html') &&
        asset.ok
        ? 'private, max-age=86400'
        : 'private, no-cache',
    )
    reply.headers.set('Referrer-Policy', 'no-referrer')
    reply.headers.set('Permissions-Policy', 'camera=(), geolocation=()')
    return reply
  }
  const store = new Store(env.DB)
  const path = url.pathname.slice(4)
  const verb = request.method
  let body: unknown
  if (verb === 'POST') {
    requireThat(request.headers.get('Origin') === url.origin, 403, 'Please use the family app.')
    requireThat(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 415)
    requireThat(Number(request.headers.get('Content-Length')) <= 25_000_000, 413)
    body = await request.json().catch(() => {
      throw new Failure(400, 'Invalid file.')
    })
  }
  if (path === '/parent/login' && verb === 'POST') return login(env, subject, body, expires)
  if (path.startsWith('/parent/')) {
    const token = await adult(env.DB, subject, request)
    if (path === '/parent/logout' && verb === 'POST') {
      await store.query('DELETE FROM adult_sessions WHERE token_hash=?', token).run()
      return { ok: true }
    }
    const { management } = await import('./parent')
    return management(store, verb, path.slice(8), body, url.searchParams, env.BACKUPS)
  }
  if (path === '/game' && verb === 'GET') {
    const p = await store.profile()
    return p ? game(store, p) : null
  }
  if (verb === 'POST' && ['/checkpoint', '/reveal', '/decorate', '/probe'].includes(path)) {
    const p = await store.profile()
    conflict(p && sameRestore(p, body))
    if (path === '/checkpoint') return checkpoint(store, p, body)
    if (path === '/probe') return reserve(store, p, body)
    if (path === '/reveal') return reveal(store, p, body)
    return decorate(store, p, body)
  }
  throw new Failure(404, 'Unknown API route.')
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const value = await handle(request, env)
      return value instanceof Response ? value : Response.json(value, { headers: apiHeaders })
    } catch (error) {
      const reason =
        error instanceof Failure
          ? error
          : error instanceof z.ZodError
            ? new Failure(400, 'Please check the record format and version.')
            : /quota|limit exceeded|too many requests/i.test(String(error))
              ? new Failure(
                  503,
                  'Storage limit reached. Keep this tab open and retry when capacity returns.',
                )
              : new Failure(503, 'Storage unavailable. Keep this tab open and retry.')
      return Response.json({ error: reason.message }, { status: reason.status, headers: apiHeaders })
    }
  },
}
