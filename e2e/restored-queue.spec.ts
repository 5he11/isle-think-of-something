import { expect, test, type Page } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

const click = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).click()
async function unlock(page: Page) {
  await click(page, 'Parent Mode')
  await page.getByLabel('Parent PIN', { exact: true }).fill(testPin)
  await click(page, 'Unlock')
}

test('C02 C03 C05 an offline Stop keeps its local copy after another device restores the same revision', async ({
  browser,
  page: tablet,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await tablet.goto('/')
  for (const step of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic', 'Lots'])
    await click(tablet, step)
  await expect(tablet.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
  const before = await family.read()
  const laptop = await browser.newPage({ baseURL })
  try {
    await laptop.goto('/')
    await unlock(laptop)
    await click(laptop, 'Family data')
    await click(laptop, 'Prepare backup')
    const downloaded = laptop.waitForEvent('download')
    await click(laptop, 'Download')
    const file = await (await downloaded).path()
    await laptop.locator('.preview').getByRole('button', { name: 'Cancel' }).click()

    await tablet.context().setOffline(true)
    const idea = 'a small paper umbrella'
    await tablet.getByLabel('Idea', { exact: true }).fill(idea)
    await click(tablet, 'Add idea')
    await click(tablet, 'Stop')
    await expect(tablet.getByText('Not saved yet.', { exact: true })).toBeVisible()

    // Keep a second backup preview in flight while replacing the profile.
    let release!: () => void
    const hold = new Promise<void>((done) => {
      release = done
    })
    let captured = false
    await laptop.route(
      '**/api/parent/backup',
      async (route) => {
        const response = await route.fetch()
        captured = true
        await hold
        await route.fulfill({ response })
      },
      { times: 1 },
    )
    try {
      await click(laptop, 'Prepare backup')
      await expect.poll(() => captured).toBe(true)
      await laptop.getByLabel('Backup file', { exact: true }).setInputFiles(file)
      await click(laptop, 'Validate and review')
      await laptop.getByLabel(/Replace this profile/).check()
      const loaded = laptop.waitForResponse('**/api/parent/family?*')
      await click(laptop, 'Confirm restore')
      expect((await loaded).ok()).toBe(true)
      await expect(laptop.getByRole('button', { name: 'Confirm restore' })).toHaveCount(0)
    } finally {
      release()
    }
    await expect(laptop.getByRole('button', { name: 'Prepare backup' })).toBeEnabled()
    await expect(laptop.locator('.preview')).toHaveCount(0)
    const restored = await family.read()
    expect(restored.rounds).toEqual(before.rounds)
    expect(restored.restore_id).not.toBe(before.restore_id)
    const reconnect = tablet.waitForResponse('**/api/checkpoint')
    await tablet.context().setOffline(false)
    const rejected = await reconnect
    expect(rejected.status()).toBe(409)
    const retry = tablet.waitForResponse('**/api/checkpoint')
    await click(tablet, 'Retry save')
    const replay = await retry
    expect(replay.status()).toBe(409)
    expect(replay.request().postDataJSON()).toEqual(rejected.request().postDataJSON())
    await expect(tablet.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
    await click(tablet, 'Back to the island')
    await unlock(tablet)
    await click(tablet, 'Review local copy')
    const preview = JSON.parse(await tablet.locator('.preview pre').innerText())
    expect(preview.unconfirmed).toMatchObject([{ stage: 'STOPPED', raw_ideas: [{ text: idea }] }])
    expect(await family.read()).toEqual(restored)
  } finally {
    await laptop.close()
  }
})
