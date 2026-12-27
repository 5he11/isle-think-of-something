import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
import { isParentPin, pinFormat } from '../src/parentPin'

export interface Env {
  DB: D1Database
  BACKUPS?: R2Bucket
  ASSETS: Fetcher
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUD?: string
  PARENT_PIN?: string
  LOCAL_DEV?: string
}
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function requireThat(ok: unknown, status = 400, message = 'Invalid request.'): asserts ok {
  if (!ok) throw new Failure(status, message)
}
let keys: ReturnType<typeof createRemoteJWKSet> | undefined
let keyIssuer = ''
export async function identity(request: Request, env: Env) {
  const url = new URL(request.url)
  if (env.LOCAL_DEV === 'true' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    return { subject: 'local-test', expires: Infinity }
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  const team = env.ACCESS_TEAM_DOMAIN
  requireThat(
    url.protocol === 'https:' &&
      token &&
      team &&
      /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) &&
      env.ACCESS_AUD,
    401,
    'Family sign-in required.',
  )
  const issuer = 'https://' + team
  if (!keys || keyIssuer !== issuer) {
    keys = createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'))
    keyIssuer = issuer
  }
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp', 'email'],
    })
    requireThat(payload.sub && payload.email && typeof payload.exp === 'number')
    return { subject: payload.sub, expires: payload.exp * 1000 }
  } catch {
    throw new Failure(401, 'Please renew family sign-in.')
  }
}
export async function digest(input: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
export async function login(env: Env, subject: string, input: unknown, familyExpiry: number) {
  const configured = env.PARENT_PIN
  requireThat(
    isParentPin(configured),
    503,
    'A parent needs to set the PARENT_PIN secret in Cloudflare to ' + pinFormat + ' and deploy the change.',
  )
  const { pin } = z.object({ pin: z.string() }).parse(input)
  requireThat(isParentPin(pin), 400, 'Enter ' + pinFormat + ' for the Parent PIN.')
  const now = Date.now(),
    db = env.DB
  const attempts = await db
    .prepare(
      `INSERT INTO pin_attempts VALUES(?,?,1)
 ON CONFLICT(subject) DO UPDATE SET
 attempts=CASE WHEN window_end<=? THEN 1 ELSE attempts+1 END,
 window_end=CASE WHEN window_end<=? THEN excluded.window_end ELSE window_end END
 RETURNING attempts`,
    )
    .bind(subject, now + 300000, now, now)
    .first<number>('attempts')
  requireThat(attempts && attempts <= 5, 429, 'Please wait five minutes before trying the PIN again.')
  const [actual, expected] = await Promise.all([digest(pin), digest(configured)])
  let mismatch = 0
  for (let i = 0; i < expected.length; i++) mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i)
  requireThat(mismatch === 0, 403, 'Please check the PIN.')
  // A later family sign-in must not revive an earlier adult session.
  const expires = Math.min(familyExpiry, now + 30 * 60 * 1000)
  requireThat(expires > Date.now(), 401, 'Please renew family sign-in.')
  const token = crypto.randomUUID()
  await db.batch([
    db.prepare('DELETE FROM pin_attempts WHERE subject=?').bind(subject),
    db.prepare('DELETE FROM adult_sessions WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO adult_sessions VALUES(?,?,?)').bind(await digest(token), subject, expires),
  ])
  return { token, validForMs: Math.max(0, expires - Date.now()) }
}
export async function adult(db: D1Database, subject: string, request: Request) {
  const hash = await digest(request.headers.get('X-Parent') ?? '')
  const session = await db
    .prepare('SELECT 1 FROM adult_sessions WHERE token_hash=? AND subject=? AND expires>?')
    .bind(hash, subject, Date.now())
    .first()
  requireThat(session, 403, 'Please unlock Parent Mode.')
  return hash
}
