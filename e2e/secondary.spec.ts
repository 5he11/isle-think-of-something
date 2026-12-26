import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import type { Game, Settings, Family, Round } from '../src/domain/types'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const click = (page: Page, name: string | RegExp) => button(page, name).click()
const saved = (page: Page) => expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()

// A disposable profile on the isolated D1 database created by playwright.config.ts.
// Deleting a profile revokes all adult sessions, so sign in again before setup.
async function freshFamily(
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
  const login = async () => String((await post('parent/login', { pin: '246810' })).token)
  const loadGame = async (): Promise<Game | null> => (await request.get('/api/game')).json()
  if (await loadGame()) await post('parent/delete-all', { confirm: true }, await login())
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
    await post('parent/settings', { settings }, token)
  }
  return { post, read, change }
}
async function keyboard(page: Page, name: string | RegExp) {
  const target = button(page, name)
  await expect(target).toBeVisible()
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((e) => document.activeElement === e)) {
      await page.keyboard.press('Enter')
      return
    }
    await page.keyboard.press('Tab')
  }
  throw new Error('Cannot reach ' + name + ' using Tab')
}

async function start(page: Page, mode: RegExp, genre?: RegExp) {
  await click(page, 'Start a visit')
  await click(page, mode)
  if (genre) await click(page, genre)
  await click(page, 'Draw a topic')
  await click(page, 'Some')
}

test('T28 T29 T50 T51: optional paper writing and independent island settings', async ({
  page,
  baseURL,
  request,
}) => {
  const family = await freshFamily(request, baseURL, {
    reward_system_enabled: false,
    paper_enabled: true,
    animations_enabled: true,
    reduced_motion: true,
  })
  await page.goto('/')
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Explorer Book')).toHaveCount(0)

  // No island is needed for the observer route, optional stretch or quiet plan.
  await start(page, /^Story Portal/)
  await click(page, 'An observer')
  await click(page, 'Use this character')
  await click(page, 'Need a clue')
  await page.getByLabel('Idea', { exact: true }).fill('a green stripe')
  await click(page, 'Add idea')
  await click(page, "I'm done for now")
  await click(page, 'Keep them all')
  await page.getByLabel('What could happen next?').fill('two shadows')
  await click(page, 'Add and finish')
  await click(page, 'Yes, quiet time')
  await expect(page.getByRole('heading', { name: 'Quiet time' })).toBeVisible()
  await expect(page.getByText('a green stripe')).toBeVisible()
  await expect(page.getByText('two shadows')).toBeVisible()
  await expect(button(page, 'Stop')).toBeVisible()
  await click(page, 'Finish')
  await saved(page)
  await expect(page.getByText('Sea you later')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/flag|badge|unlock|reward|Explorer Visit/i)
  const disabled = await family.read()
  expect(disabled.rounds[0]).toMatchObject({
    paper_invited: true,
    stage: 'CHILD_COMPLETE',
    perspective_used: 'observer',
    stretch: 'two shadows',
    raw_idea_count: 1,
    assistance: { child_requested_hint_count: 1 },
    optional_offline_writing: { attempted: null },
    reward_context: { reward_system_enabled: false, reward_event_ids: [] },
  })
  expect(disabled.events).toHaveLength(0)

  // Hide the island with recording enabled, then pause recording as well.
  await family.change({ reward_system_enabled: true, island_visible: false, record_hidden: true })
  await page.reload()
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Explore')).toHaveCount(0)
  await start(page, /^Change Lab/)
  await click(page, 'Skip character')
  await click(page, 'Help')
  await click(page, 'Skip')
  await saved(page)
  expect((await family.read()).adventure.unique_eligible_visit_count).toBe(1)
  await family.change({ record_hidden: false })
  await page.reload()
  await start(page, /^Idea Basket/, /^Description/)
  await click(page, 'I need information first')
  await click(page, "I'm done for now")
  await click(page, 'Finish without choosing')
  await click(page, 'Yes, quiet time')
  await keyboard(page, 'Stop')
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await saved(page)
  const paused = await family.read()
  expect(paused.adventure.unique_eligible_visit_count).toBe(1)
  expect(paused.rounds[0].actions).toEqual(['information_needed', 'stop'])
  expect(paused.rounds[0].paper_invited).toBe(true)

  // An existing deferred flag survives disabling and re-enabling the island.
  await family.change({ island_visible: true, reward_system_enabled: false })
  await page.reload()
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Decorate')).toHaveCount(0)
  await family.change({ reward_system_enabled: true })
  await page.reload()
  await expect(page.locator('.sailor')).toHaveCSS('animation-name', 'none')
  await click(page, 'Decorate')
  await click(page, 'Flag symbol')
  await expect(button(page, 'Leaf')).toBeVisible()
  await keyboard(page, 'Stop')
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  expect((await family.read()).adventure.offered_pools).toEqual(['flag_symbols_v1'])
})

test('T60: keep the collection after the final chapter and enter the first Island Season', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { reduced_motion: true, animations_enabled: true })
  // Start with a real exposure to obtain a current, unmodified client snapshot.
  await page.goto('/')
  await click(page, 'Start a visit')
  await click(page, /^Idea Basket/)
  await click(page, /^Story /)
  const exposed = page.waitForRequest((r) => r.url().endsWith('/api/checkpoint'))
  await click(page, 'Draw a topic')
  await saved(page)
  const template = (await exposed).postDataJSON().round as Round
  expect(template.stage).toBe('FAMILIARITY_CHECK_OPTIONAL')
  async function skippedVisits(count: number, first = false) {
    for (let i = 0; i < count; i++) {
      const round = structuredClone(template)
      if (first && i === 0) round.revision = 1
      else {
        round.round_id = crypto.randomUUID()
        round.prompt_seen_before = true
      }
      round.stage = 'SKIPPED'
      round.skips.prompt_skipped = true
      round.actions = ['skip']
      await family.post('checkpoint', { round, request_id: crypto.randomUUID() })
    }
  }
  await skippedVisits(55, true)
  const completed = (await family.read()).adventure
  expect(completed.unique_eligible_visit_count).toBe(55)
  expect(completed.current_chapter).toBe('main_complete')
  expect(completed.unlocked_milestone_ids).toHaveLength(10)
  await page.reload()
  await click(page, 'Explore')
  await expect(page.getByText('Island Seasons', { exact: true })).toBeVisible()
  await click(page, 'Decorate')
  await click(page, 'Sculpture')
  await click(page, 'Dolphin')
  await expect(button(page, 'Start a visit')).toBeVisible()

  // Replay remains available and the child can still leave from the keyboard.
  await keyboard(page, 'Start a visit')
  await keyboard(page, /^Idea Basket/)
  await keyboard(page, /^Opinion/)
  await keyboard(page, 'Draw a topic')
  await keyboard(page, 'Stop')
  await saved(page)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  expect((await family.read()).adventure.unique_eligible_visit_count).toBe(56)
  await skippedVisits(10)
  const beforeSeason = (await family.read()).adventure
  expect(beforeSeason.unique_eligible_visit_count).toBe(66)
  expect(beforeSeason.offered_pools).not.toContain('spring_v1')
  await page.reload()
  await start(page, /^Idea Basket/, /^Opinion/)
  await click(page, 'Need a clue')
  await click(page, "I'm done for now")
  await click(page, 'Finish without choosing')
  await expect(page.getByText('Spring tree', { exact: true })).toBeVisible()
  await click(page, 'Butterfly')
  await expect(button(page, 'Start a visit')).toBeVisible()
  await page.reload()
  await click(page, 'Decorate')
  await expect(button(page, /Sculpture.*Dolphin/)).toBeVisible()
  await expect(button(page, /Spring tree.*Butterfly/)).toBeVisible()
  const season = (await family.read()).adventure
  expect(season.unique_eligible_visit_count).toBe(67)
  expect(season.current_chapter).toBe('island_seasons')
  expect(season.unlocked_milestone_ids).toEqual([...completed.unlocked_milestone_ids, 'season_1'])
  expect(season.cosmetic_equipped).toMatchObject({ sculpture: 'dolphin', tree_decoration: 'butterfly' })
})
