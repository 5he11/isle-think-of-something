import { expect, test as base, webkit, type Browser, type Page } from '@playwright/test'
import type { Family, Game, Round } from '../src/domain/types'
import { freshFamily, testPin } from './fixture'

// Use independent contexts in each project by default. For a cross-browser
// handoff, keep the project's desktop browser and launch WebKit for touch.
const test = base.extend<{ tabletBrowser: Browser }>({
  tabletBrowser: async ({ browser }, use) => {
    if (process.env.ISLE_WEBKIT_TABLET !== '1') return use(browser)
    // Playwright otherwise inherits the desktop project's executable path.
    const touch = await webkit.launch({ executablePath: webkit.executablePath() })
    try {
      await use(touch)
    } finally {
      await touch.close()
    }
  },
})

const idea = '  A paper bird on a green sail  '
const firstNote = 'Synthetic note from the tablet'
const revisedNote = 'Synthetic laptop update\nThe idea came before the reminder.'
const staleNote = 'Unsaved tablet edit'
const click = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).click()
const observation = (page: Page) => page.getByRole('textbox', { name: 'Parent observation', exact: true })

async function start(page: Page, probe = false) {
  await click(page, 'Start a visit')
  if (probe) await click(page, 'New Adventure')
  await click(page, /^Idea Basket/)
  await click(page, /^Story /)
  await click(page, 'Draw a topic')
  await click(page, 'Lots')
}

async function loadIsland(page: Page, reload = false) {
  const loaded = page.waitForResponse('**/api/game')
  if (reload) await page.reload()
  else await page.goto('/')
  const response = await loaded
  expect(response.status()).toBe(200)
  const game: Game = await response.json()
  for (const privateText of [firstNote, revisedNote, staleNote, idea]) {
    expect(JSON.stringify(game)).not.toContain(JSON.stringify(privateText))
  }
  await click(page, 'Explorer Book')
  await expect(page.getByText('First Landing', { exact: true })).toBeVisible()
  return game
}

async function review(page: Page, round: Round) {
  await click(page, 'Parent Mode')
  await page.getByLabel('Parent PIN', { exact: true }).fill(testPin)
  const loaded = page.waitForResponse((r) => r.url().includes('/api/parent/family?'))
  await click(page, 'Unlock')
  const family: Family = await (await loaded).json()
  const history = page.locator('.history button')
  await expect(history).toHaveCount(2)
  await history.filter({ hasText: round.prompt_text }).click()
  await expect(page.getByRole('heading', { name: round.prompt_text, exact: true })).toBeVisible()
  expect(await page.locator('ol .exact').first().textContent()).toBe(idea)
  return family
}

async function saveNote(page: Page, text: string, status = 200) {
  await observation(page).fill(text)
  const response = page.waitForResponse('**/api/parent/observe')
  await click(page, 'Save observations')
  const result = await response
  expect(result.status()).toBe(status)
  if (status === 200) await expect(page.getByText('Observations saved.', { exact: true })).toBeVisible()
  return result.request().postDataJSON().round as Round
}

test('C02 tablet and laptop share a saved island and history while a stale note cannot overwrite a newer edit', async ({
  browser,
  tabletBrowser,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { transfer_enabled: true })
  // Browser.newPage creates its own context, so the two devices share no adult session or storage.
  const tablet = await tabletBrowser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 820, height: 1180 },
  })
  const laptop = await browser.newPage({ baseURL, hasTouch: false, viewport: { width: 1366, height: 820 } })
  try {
    await tablet.goto('/')
    await start(tablet)
    const input = tablet.getByLabel('Idea', { exact: true })
    await expect(input).toBeVisible()
    await expect(tablet.getByRole('heading', { level: 1 })).toBeFocused()
    await input.tap()
    await expect(input).toBeFocused()
    await tablet.keyboard.insertText(idea)
    await expect(input).toHaveValue(idea)
    await click(tablet, 'Add idea')
    await click(tablet, "I'm done for now")
    await click(tablet, 'Keep them all')
    await click(tablet, 'Finish without stretching')
    await click(tablet, 'Leaf')
    // Record exposure to an unseen prompt even though the child skips it.
    await start(tablet, true)
    await click(tablet, 'Skip')
    await expect(tablet.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
    await click(tablet, 'Back to the harbour')

    const initial = await family.read()
    const [skipped, round] = initial.rounds
    expect(skipped).toMatchObject({ stage: 'SKIPPED', training_or_probe: 'transfer_probe' })
    expect(round).toMatchObject({ stage: 'CHILD_COMPLETE', training_or_probe: 'training' })
    expect(initial.adventure.cosmetic_equipped.harbour_flag).toBe('leaf')
    await review(tablet, round)
    await saveNote(tablet, firstNote)
    await expect(observation(tablet)).toHaveValue(firstNote)

    const island = await loadIsland(laptop)
    expect(island.profile_id).toBe(initial.profile_id)
    expect(island.adventure?.cosmetic_equipped.harbour_flag).toBe('leaf')
    expect(island.seen.slice().sort()).toEqual([round.prompt_id, skipped.prompt_id].sort())
    const before = await review(laptop, round)
    await expect(observation(laptop)).toHaveValue(firstNote)
    await laptop.getByLabel('Adult content ideas given').fill('0')
    await laptop.getByLabel('I assessed this observation').check()
    const edit = await saveNote(laptop, revisedNote)
    expect(edit.revision).toBe(before.rounds[1].revision)
    const confirmed = await family.read()
    expect(confirmed.rounds[1]).toMatchObject({
      revision: edit.revision + 1,
      parent_observation: revisedNote,
      observation: { assessed: true },
      assistance: { adult_content_ideas_given: 0 },
      raw_ideas: round.raw_ideas,
    })
    expect(confirmed.rounds[0]).toEqual(skipped)
    expect(confirmed.adventure).toEqual(initial.adventure)
    expect(confirmed.events).toEqual(initial.events)

    await expect(observation(tablet)).toHaveValue(firstNote)
    const stale = await saveNote(tablet, staleNote, 409)
    expect(stale.revision).toBe(edit.revision)
    await expect(tablet.getByRole('alert')).toContainText('changed on another device')
    await expect(observation(tablet)).toHaveValue(staleNote)
    await expect(tablet.getByText('Observations saved.', { exact: true })).toHaveCount(0)
    expect(await family.read()).toEqual(confirmed)

    await tablet.getByText('Delete this round', { exact: true }).click()
    await tablet.getByLabel('Adventure memory').selectOption('rewind')
    await tablet.getByLabel(/Remove this round with/).check()
    const deletion = tablet.waitForResponse('**/api/parent/delete')
    await click(tablet, 'Confirm deletion')
    const refused = await deletion
    expect(refused.status()).toBe(409)
    expect(refused.request().postDataJSON().revision).toBe(stale.revision)
    await expect(tablet.getByRole('alert').filter({ hasText: 'Nothing was deleted' })).toBeVisible()
    await expect(observation(tablet)).toHaveValue(staleNote)
    expect(await family.read()).toEqual(confirmed)

    // Explicitly abandon the rejected draft. A full reload must lock Parent Mode on each device.
    for (const device of [tablet, laptop]) {
      const reloaded = await loadIsland(device, true)
      expect(reloaded.adventure).toEqual(island.adventure)
      expect(reloaded.seen.slice().sort()).toEqual(island.seen.slice().sort())
      const history = await review(device, round)
      expect(history.rounds).toEqual(confirmed.rounds)
      expect(history.events).toEqual(confirmed.events)
      await expect(observation(device)).toHaveValue(revisedNote)
      await expect(device.getByLabel('Adult content ideas given')).toHaveValue('0')
      await expect(device.getByLabel('I assessed this observation')).toBeChecked()
    }
  } finally {
    await Promise.all([tablet.close(), laptop.close()])
  }
})

test('C02 stale Settings and Prompts cannot undo a timing or topic withdrawal', async ({
  browser,
  tabletBrowser,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { timing_enabled: true, bank_reviewed: true })
  const initial = (await family.read()).settings
  const tablet = await tabletBrowser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 820, height: 1180 },
  })
  const laptop = await browser.newPage({ baseURL, hasTouch: false, viewport: { width: 1366, height: 820 } })
  const timing = (p: Page) => p.getByLabel(/Record passive timing/)
  const approval = (p: Page) => p.getByLabel(/reviewed and approve all 300/)
  const pseudonym = tablet.getByLabel('Export pseudonym')
  async function open(p: Page, tab: 'Settings' | 'Prompts') {
    if (p.url() === 'about:blank') await p.goto('/')
    else await p.reload()
    await click(p, 'Parent Mode')
    await p.getByLabel('Parent PIN', { exact: true }).fill(testPin)
    await click(p, 'Unlock')
    await click(p, tab)
  }
  async function save(p: Page, button: string, status: 200 | 409) {
    const response = p.waitForResponse('**/api/parent/settings')
    await click(p, button)
    expect((await response).status()).toBe(status)
    if (status === 409)
      await expect(p.getByRole('alert').filter({ hasText: 'changed on another device' })).toBeVisible()
    else await expect(p.getByText('Saved.', { exact: true })).toBeVisible()
  }
  try {
    await open(tablet, 'Settings')
    await expect(timing(tablet)).toBeChecked()
    await pseudonym.fill('Sail')
    await open(laptop, 'Settings')
    await timing(laptop).uncheck()
    await save(laptop, 'Save all settings', 200)
    await save(tablet, 'Save all settings', 409)
    await expect(pseudonym).toHaveValue('Sail')
    expect((await family.read()).settings).toEqual({ ...initial, timing_enabled: false })

    await open(tablet, 'Settings')
    await expect(timing(tablet)).not.toBeChecked()
    await expect(pseudonym).toHaveValue(initial.pseudonym)
    await pseudonym.fill('Sail')
    await save(tablet, 'Save all settings', 200)
    const revised = { ...initial, timing_enabled: false, pseudonym: 'Sail' }
    expect((await family.read()).settings).toEqual(revised)

    await click(tablet, 'Prompts')
    await expect(approval(tablet)).toBeChecked()
    await open(laptop, 'Prompts')
    await approval(laptop).uncheck()
    await save(laptop, 'Save bank review', 200)
    await expect(approval(tablet)).toBeChecked()
    await save(tablet, 'Save bank review', 409)
    expect((await family.read()).settings).toEqual({ ...revised, bank_reviewed: false })
  } finally {
    await Promise.all([tablet.close(), laptop.close()])
  }
})

test('C02 C05 T41 T43 a restored round rejects an old review at the same revision and serialises fresh edits', async ({
  browser,
  tabletBrowser,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  const tablet = await tabletBrowser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 820, height: 1180 },
  })
  const laptop = await browser.newPage({ baseURL, hasTouch: false, viewport: { width: 1366, height: 820 } })
  const openRound = async (device: Page) => {
    await device.goto('/')
    await click(device, 'Parent Mode')
    await device.getByLabel('Parent PIN', { exact: true }).fill(testPin)
    await click(device, 'Unlock')
    await device.locator('.history button').click()
  }
  try {
    await laptop.goto('/')
    await start(laptop)
    await laptop.getByLabel('Idea', { exact: true }).fill(idea)
    await click(laptop, 'Add idea')
    await click(laptop, 'Stop')
    await expect(laptop.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
    await openRound(laptop)
    await click(laptop, 'Family data')
    await click(laptop, 'Prepare backup')
    const download = laptop.waitForEvent('download')
    await click(laptop, 'Download')
    const file = await (await download).path()
    await click(laptop, 'Rounds')
    await laptop.locator('.history button').click()
    await saveNote(laptop, firstNote)
    await openRound(tablet)
    await expect(observation(tablet)).toHaveValue(firstNote)
    const old = (await family.read()).rounds[0]

    await click(laptop, 'Family data')
    const removeAll = laptop.getByLabel(/removes the entire family/)
    await removeAll.check()
    await laptop.getByLabel('Backup file', { exact: true }).setInputFiles(file)
    await click(laptop, 'Validate and review')
    await laptop.getByLabel(/Replace this profile/).check()
    const restored = laptop.waitForResponse('**/api/parent/family?*')
    await click(laptop, 'Confirm restore')
    expect((await restored).ok()).toBe(true)
    await expect(removeAll).not.toBeChecked()
    await expect(laptop.getByRole('button', { name: 'Confirm permanent deletion' })).toHaveCount(0)
    await click(laptop, 'Rounds')
    await laptop.locator('.history button').click()
    await expect(observation(laptop)).toHaveValue('')
    await saveNote(laptop, revisedNote)
    const latest = await family.read()
    expect(latest.rounds[0]).toMatchObject({
      round_id: old.round_id,
      revision: old.revision,
      parent_observation: revisedNote,
      raw_ideas: old.raw_ideas,
    })
    await saveNote(tablet, staleNote, 409)
    await expect(observation(tablet)).toHaveValue(staleNote)
    await expect(tablet.getByRole('alert')).toContainText('changed on another device')
    await tablet.getByText('Delete this round', { exact: true }).click()
    await tablet.getByLabel('Adventure memory').selectOption('rewind')
    await tablet.getByLabel(/Remove this round with/).check()
    const deletion = tablet.waitForResponse('**/api/parent/delete')
    await click(tablet, 'Confirm deletion')
    expect((await deletion).status()).toBe(409)
    await expect(tablet.getByRole('alert').filter({ hasText: 'Nothing was deleted' })).toBeVisible()
    expect(await family.read()).toEqual(latest)

    // Abandon the rejected draft and race two edits from the same restored copy.
    await openRound(tablet)
    await expect(observation(tablet)).toHaveValue(revisedNote)
    const devices = [tablet, laptop]
    const edits = ['A green kite', 'A paper boat']
    let release!: () => void
    const hold = new Promise<void>((done) => {
      release = done
    })
    await Promise.all(
      devices.map(async (device, i) => {
        await observation(device).fill(edits[i])
        await device.route(
          '**/api/parent/observe',
          async (route) => {
            await hold
            await route.continue()
          },
          { times: 1 },
        )
      }),
    )
    const replies = devices.map((device) => device.waitForResponse('**/api/parent/observe'))
    try {
      await Promise.all(
        devices.map(async (device) => {
          const sending = device.waitForRequest('**/api/parent/observe')
          await click(device, 'Save observations')
          await sending
        }),
      )
    } finally {
      release()
    }
    const statuses = (await Promise.all(replies)).map((response) => response.status())
    expect([...statuses].sort()).toEqual([200, 409])
    const loser = statuses.indexOf(409)
    await expect(devices[loser].getByRole('alert')).toBeVisible()
    await expect(observation(devices[loser])).toHaveValue(edits[loser])
    const after = await family.read()
    expect(after.rounds[0]).toEqual({
      ...latest.rounds[0],
      revision: old.revision + 1,
      parent_observation: edits[statuses.indexOf(200)],
    })
    expect(after.events).toEqual(latest.events)
  } finally {
    await Promise.all([tablet.close(), laptop.close()])
  }
})
