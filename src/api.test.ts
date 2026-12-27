import { expect, it, vi } from 'vitest'
import { api, lock, login, onParentRejection } from './api'

it.each([
  { type: 'text/html', status: 401, renew: true },
  { type: 'text/plain', status: 401, renew: true },
  { type: 'application/json; charset=utf-8', status: 403, renew: false },
])('C01 handles a $type 403 at login and in an open parent session', async ({ type, status, renew }) => {
  const refused = () =>
    new Response(renew ? 'Access denied' : JSON.stringify({ error: 'Parent access refused.' }), {
      status: 403,
      headers: { 'Content-Type': type },
    })
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(refused())
      .mockResolvedValueOnce(Response.json({ token: 'test-session', validForMs: 60000 }))
      .mockResolvedValueOnce(refused())
      .mockResolvedValue(Response.json({ ok: true })),
  )
  const relock = vi.fn()
  const unsubscribe = onParentRejection(relock)
  try {
    await expect(login('test only')).rejects.toMatchObject({ status })
    expect(relock).not.toHaveBeenCalled()
    await login('test only')
    await expect(api('/api/parent/settings', {})).rejects.toMatchObject({ status })
    expect(relock.mock.calls).toEqual([[renew]])
  } finally {
    unsubscribe()
    lock()
    vi.unstubAllGlobals()
  }
})
