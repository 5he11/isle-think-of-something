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
    expect(jwks).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})
