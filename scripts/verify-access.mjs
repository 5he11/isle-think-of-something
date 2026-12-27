// Run after npm run build. Exercise workerd over local HTTP with production identity checks.
// No Wrangler configuration, .dev.vars, stored sessions or remote bindings are loaded.
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { convertV4MiniflareOptions, Miniflare, NoOpLog, Response } from 'miniflare'

const root = resolve(import.meta.dirname, '..')
const bundle = join(root, 'dist/isle_think_of_something')
const origin = 'https://island.example.test'
const team = crypto.randomUUID() + '.cloudflareaccess.com'
const issuer = 'https://' + team
const audience = crypto.randomUUID()
const subject = crypto.randomUUID()
const pin = crypto.randomUUID()
const { privateKey, publicKey } = await generateKeyPair('RS256')
const key = { ...(await exportJWK(publicKey)), kid: crypto.randomUUID() }
const issue = (expiry, sub = subject, aud = audience) =>
  new SignJWT({ email: 'synthetic@example.test' })
    .setProtectedHeader({ alg: 'RS256', kid: key.kid })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience(aud)
    .setExpirationTime(expiry)
    .sign(privateKey)

const settings = {
  display_name: '',
  pseudonym: 'Fixture',
  reward_system_enabled: true,
  reward_notifications_enabled: true,
  island_visible: true,
  record_hidden: true,
  reduced_motion: false,
  animations_enabled: true,
  transfer_enabled: false,
  transfer_lower: false,
  paper_enabled: false,
  timing_enabled: false,
  bank_reviewed: false,
  backup_reminder: false,
  overrides: {},
  inaccessible_threshold: 2,
}

let jwks = 0
let unexpected = 0
let requests = 0
let phase = 'loading the compiled Worker (run npm run build first)'
function start() {
  const assets = readdirSync(join(bundle, 'assets')).filter((name) => name.endsWith('.js'))
  const files = ['index.js', ...assets.map((name) => 'assets/' + name)]
  const worker = {
    name: 'verify-access',
    compatibilityDate: '2026-06-01',
    modulesRoot: bundle,
    modules: files.map((name) => ({ type: 'ESModule', path: join(bundle, name) })),
    bindings: { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience, PARENT_PIN: pin },
    d1Databases: ['DB'],
    serviceBindings: {
      ASSETS(request) {
        const path = new URL(request.url).pathname
        if (path !== '/' && path !== '/manifest.webmanifest') return new Response(null, { status: 404 })
        return new Response(readFileSync(join(root, 'dist/client', path === '/' ? 'index.html' : path)))
      },
    },
    // All outbound requests terminate here. Only this run's public key is available.
    outboundService(request) {
      if (request.url === issuer + '/cdn-cgi/access/certs' && request.method === 'GET') {
        jwks++
        return Response.json({ keys: [key] })
      }
      unexpected++
      return new Response(null, { status: 403 })
    },
  }
  return new Miniflare(
    convertV4MiniflareOptions({
      workers: [worker],
      host: '127.0.0.1',
      port: 0,
      cf: false,
      d1Persist: false,
      log: new NoOpLog(),
    }),
  )
}

// Only print fixed check names, routes and status codes on failure. Never print exceptions,
// request headers, response bodies, keys or database contents.
function check(ok, label) {
  if (!ok) {
    phase += ' — ' + label
    throw new Error()
  }
}

async function verify(local) {
  phase = 'applying local migrations'
  const db = await local.getD1Database('DB')
  const dir = join(root, 'migrations')
  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync(join(dir, file), 'utf8').replace(/^--.*$/gm, '')
    await db.batch(
      sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s)),
    )
  }

  async function call(status, path, { jwt, token, body, site = origin } = {}) {
    phase = path
    const headers = { Origin: site, 'Content-Type': 'application/json' }
    if (jwt) headers['Cf-Access-Jwt-Assertion'] = jwt
    if (token) headers['X-Parent'] = token
    const res = await local.dispatchFetch(site + path, {
      headers,
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
      redirect: 'manual',
    })
    requests++
    check(res.status === status, 'expected ' + status + ', received ' + res.status)
    const api = path.startsWith('/api/')
    const cache = api || !res.ok ? 'private, no-store' : 'private, no-cache'
    check(res.headers.get('cache-control') === cache, 'cache policy')
    const text = await res.text()
    if (!res.ok) check(!text.includes(settings.pseudonym), 'private response leaked')
    return api ? JSON.parse(text) : text
  }

  const backup = '/api/parent/backup'
  const login = '/api/parent/login'
  const manifest = '/manifest.webmanifest'
  for (const site of [origin, 'https://preview.example.test']) {
    for (const path of ['/', manifest, '/api/game', backup]) await call(401, path, { site })
  }
  const expiry = Math.ceil(Date.now() / 1000) + 5
  const jwt = await issue(expiry)
  const other = await issue(expiry + 120, crypto.randomUUID())
  await call(401, backup, { jwt: await issue(expiry + 120, subject, 'wrong-app') })
  await call(200, '/', { jwt })
  await call(200, manifest, { jwt })
  const { token } = await call(200, login, { jwt, body: { pin } })
  await call(200, '/api/parent/setup', { jwt, token, body: { consent: true, settings } })
  const before = await call(200, backup, { jwt, token })
  check(before.settings.pseudonym === settings.pseudonym, 'confirmed record missing')
  for (const session of [{ jwt }, { jwt: other, token }]) {
    await call(403, backup, session)
    await call(403, '/api/parent/delete-all', { ...session, body: { confirm: true } })
  }

  // Use the actual workerd clock. Renewal must restore the game without reviving the old PIN session.
  await wait(expiry * 1000 + 150 - Date.now())
  await call(401, backup, { jwt, token })
  await call(401, manifest, { jwt })
  const renewal = await issue(expiry + 120)
  await call(200, '/api/game', { jwt: renewal })
  await call(403, backup, { jwt: renewal, token })
  const next = await call(200, login, { jwt: renewal, body: { pin } })
  const adult = { jwt: renewal, token: next.token }
  const family = await call(200, '/api/parent/family', adult)
  check(family.r2 === false, 'expected D1 only')
  await call(404, '/api/parent/snapshots', adult)

  // Fail the final statement of a real write batch, after the settings update.
  phase = 'simulating D1 quota exhaustion'
  await db
    .prepare(
      "CREATE TRIGGER fail_save BEFORE UPDATE OF version ON profiles BEGIN SELECT RAISE(ABORT,'quota exceeded'); END",
    )
    .run()
  const edit = {
    settings_revision: family.settings_revision,
    settings: { ...settings, reduced_motion: true },
  }
  const failed = await call(503, '/api/parent/settings', { ...adult, body: edit })
  check(failed.error.startsWith('Storage limit'), 'quota feedback')
  // A backup needs read access and an active parent session. Even a correct
  // PIN must not open a new session if D1 cannot record the attempt.
  await db
    .prepare(
      "CREATE TRIGGER fail_login BEFORE INSERT ON pin_attempts BEGIN SELECT RAISE(ABORT,'quota exceeded'); END",
    )
    .run()
  const blocked = await call(503, login, { jwt: renewal, body: { pin } })
  check(blocked.error.startsWith('Storage limit') && !('token' in blocked), 'login during write limit')
  await call(403, backup, { jwt: renewal })
  const after = await call(200, backup, adult)
  check(JSON.stringify(after) === JSON.stringify(before), 'backup changed after failed save')
  await db.prepare('DROP TRIGGER fail_login').run()
  await db.prepare('DROP TRIGGER fail_save').run()
  await call(200, '/api/parent/settings', { ...adult, body: edit })
  check((await call(200, backup, adult)).settings.reduced_motion, 'retry was not committed')
  await call(200, '/api/parent/logout', { ...adult, body: {} })
  await call(403, backup, adult)
  const fresh = await call(200, login, { jwt: renewal, body: { pin } })
  const recovered = await call(200, backup, { jwt: renewal, token: fresh.token })
  check(recovered.settings.reduced_motion, 'fresh unlock after write recovery')
  check(jwks === 1 && unexpected === 0, 'unexpected outbound traffic')
}

let local
try {
  local = start()
  await verify(local)
  console.log(
    'Local Worker checks for C01/C04/C05 passed with ' +
      requests +
      ' requests, one JWKS lookup and no external traffic.',
  )
} catch {
  console.error('Access verification failed during ' + phase)
  process.exitCode = 1
} finally {
  await local?.dispose()
}
