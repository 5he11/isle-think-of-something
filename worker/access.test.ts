import { it, expect, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import worker from './index'
import type { Env } from './access'

it('C01 production and aliases require a signed, unexpired family identity scoped to the app', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const key = { ...(await exportJWK(publicKey)), kid: 'fixture' }
  const team = 'synthetic.cloudflareaccess.com'
  const aud = 'synthetic-app'
  const site = 'https://game.example.test'
  const now = Math.floor(Date.now() / 1000)
  const env = {
    ACCESS_TEAM_DOMAIN: team,
    ACCESS_AUD: aud,
    LOCAL_DEV: 'true',
    ASSETS: { fetch: async () => new Response('private asset') },
  } as unknown as Env
  async function issue(exp: number, audience = aud) {
    return new SignJWT({ email: 'parent@example.test' })
      .setProtectedHeader({ alg: 'RS256', kid: key.kid })
      .setIssuer('https://' + team)
      .setSubject('synthetic')
      .setAudience(audience)
      .setExpirationTime(exp)
      .sign(privateKey)
  }
  function read(token: string, origin = site, path = '/') {
    return worker.fetch(
      new Request(origin + path, {
        headers: { 'Cf-Access-Jwt-Assertion': token },
      }),
      env,
    )
  }
  const jwks = vi.fn(async () => Response.json({ keys: [key] }))
  vi.stubGlobal('fetch', jwks)
  try {
    for (const domain of [site, 'https://preview.example.test'])
      for (const route of ['/', '/api/game']) {
        expect((await read('', domain, route)).status).toBe(401)
      }
    expect((await read(await issue(now - 1))).status).toBe(401)
    expect((await read(await issue(now + 60, 'different-app'))).status).toBe(401)
    const asset = await read(await issue(now + 60))
    expect(await asset.text()).toBe('private asset')
    expect(asset.headers.get('Content-Security-Policy')).toContain("connect-src 'self'")
    expect(asset.headers.get('Cache-Control')).toBe('private, no-cache')
    const signed = await issue(now + 60)
    expect((await read(signed, site, '/manifest.webmanifest')).headers.get('Cache-Control')).toBe(
      'private, no-cache',
    )
    expect((await read(signed, site, '/assets/index-example.js')).headers.get('Cache-Control')).toBe(
      'private, max-age=86400',
    )
    expect((await read('', site, '/manifest.webmanifest')).headers.get('Cache-Control')).toBe(
      'private, no-store',
    )
    expect(jwks).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('C01 Parent Mode expires with family sign-in and a renewal requires a separate PIN', async () => {
  const { Miniflare, convertV4MiniflareOptions } = await import('miniflare')
  const { readFileSync } = await import('node:fs')
  const local = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'access-expiry',
          compatibilityDate: '2026-06-01',
          modules: true,
          script: 'export default {fetch(){return new Response(null)}}',
          d1Databases: ['DB'],
        },
      ],
    }),
  )
  try {
    const db = (await local.getD1Database('DB')) as unknown as D1Database
    const migration = readFileSync('migrations/0001_family.sql', 'utf8').replace(/^--.*$/gm, '')
    await db.batch(
      migration
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s)),
    )
    const team = 'fixture-renewal.cloudflareaccess.com'
    const origin = 'https://island.example.test'
    const aud = 'test-audience'
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const key = { ...(await exportJWK(publicKey)), kid: 'example' }
    vi.stubGlobal('fetch', async () => Response.json({ keys: [key] }))
    const env = {
      DB: db,
      ACCESS_TEAM_DOMAIN: team,
      ACCESS_AUD: aud,
      PARENT_PIN: '0bserve! the Tide',
    } as Env
    const now = Math.floor(Date.now() / 1000)
    const issue = (expiry: number) =>
      new SignJWT({ email: 'adult@example.test' })
        .setProtectedHeader({ alg: 'RS256', kid: key.kid })
        .setSubject('synthetic-parent')
        .setIssuer('https://' + team)
        .setAudience(aud)
        .setExpirationTime(expiry)
        .sign(privateKey)
    const authorise = async (jwt: string) =>
      worker.fetch(
        new Request(origin + '/api/parent/login', {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json', 'Cf-Access-Jwt-Assertion': jwt },
          body: JSON.stringify({ pin: env.PARENT_PIN }),
        }),
        env,
      )
    const exp = now + 45
    const reply = await authorise(await issue(exp))
    expect(reply.status).toBe(200)
    const { token, validForMs } = (await reply.json()) as { token: string; validForMs: number }
    expect(validForMs).toBeGreaterThan(0)
    expect(validForMs).toBeLessThanOrEqual(45000)
    expect(await db.prepare('SELECT expires FROM adult_sessions').first('expires')).toBe(exp * 1000)
    const renewal = await issue(now + 7200)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime((exp + 1) * 1000)
    const after = await worker.fetch(
      new Request(origin + '/api/parent/family', {
        headers: { 'Cf-Access-Jwt-Assertion': renewal, 'X-Parent': token },
      }),
      env,
    )
    expect(after.status).toBe(403)
    const next = await authorise(renewal)
    expect(next.status).toBe(200)
    expect(await next.json()).toMatchObject({ validForMs: 1800000 })
  } finally {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    await local.dispose()
  }
}, 30000)
