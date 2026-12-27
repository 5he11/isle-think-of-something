import { expect, type APIRequestContext } from '@playwright/test'
import type { Game, Settings, Family, Round } from '../src/domain/types'

// Public synthetic value for Playwright's disposable local Worker only.
// Exercise the entire flow with a leading zero, capitals, a space and a symbol.
export const testPin = '0Sea breeze!7'

// A disposable profile on the isolated D1 database created by playwright.config.ts.
// Deleting a profile revokes all adult sessions, so sign in again before setup.
export async function freshFamily(
  request: APIRequestContext,
  baseURL: string | undefined,
  options: Partial<Settings>,
) {
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL))
    throw new Error('Local Playwright server required')
  const origin = baseURL
  const post = async (route: string, data: unknown, token = '') => {
    const response = await request.post('/api/' + route, { headers: { origin, 'X-Parent': token }, data })
    expect(response.status(), route).toBe(200)
    return response.json()
  }
  const login = async () => String((await post('parent/login', { pin: testPin })).token)
  const loadGame = async (): Promise<Game | null> => (await request.get('/api/game')).json()
  const previous = await loadGame()
  if (previous)
    await post('parent/delete-all', { confirm: true, restore_id: previous.restore_id }, await login())
  const token = await login()
  const settings: Settings = {
    display_name: '',
    pseudonym: 'H',
    bank_reviewed: true,
    backup_reminder: false,
    reward_system_enabled: true,
    reward_notifications_enabled: true,
    island_visible: true,
    record_hidden: true,
    reduced_motion: false,
    animations_enabled: false,
    transfer_enabled: false,
    transfer_lower: false,
    paper_enabled: false,
    timing_enabled: false,
    overrides: {},
    inaccessible_threshold: 2,
    ...options,
  }
  await post('parent/setup', { consent: true, settings }, token)
  const read = async (): Promise<Family> => {
    const result = await request.get('/api/parent/family', { headers: { 'X-Parent': token } })
    expect(result.status()).toBe(200)
    return result.json()
  }
  const change = async (patch: Partial<Settings>) => {
    Object.assign(settings, patch)
    const { settings_revision } = await read()
    await post('parent/settings', { settings, settings_revision }, token)
  }
  const observe = (round: Round) => post('parent/observe', { round }, token)
  return { post, read, change, observe }
}
