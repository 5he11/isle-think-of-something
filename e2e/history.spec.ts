import { expect, test } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

// Only this file needs Chromium's native back/forward cache. Keep the project's
// executable, viewport, touch settings and all other Playwright defaults.
test.skip(({ browserName }) => browserName !== 'chromium', 'Uses Chromium back/forward cache')
test.use({
  launchOptions: async ({ launchOptions }, use) => {
    await use({
      ...launchOptions,
      ignoreDefaultArgs: ['--disable-back-forward-cache'],
    })
  },
})

test('C01 C04 Back cannot reopen private history or a prepared backup before PIN expiry', async ({
  page,
  request,
  baseURL,
}) => {
  await freshFamily(request, baseURL, { pseudonym: 'Private history fixture' })
  const words = 'A boat with a paper sail'
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name: string | RegExp) => button(name).click()
  const pin = page.getByLabel('Parent PIN', { exact: true })
  const history = page.locator('.history button')
  const preview = page.locator('.preview pre')

  await page.goto('/')
  await click('Start a visit')
  await click(/^Idea Basket/)
  await click(/^Story /)
  await click('Draw a topic')
  await click('Some')
  await page.getByLabel('Idea', { exact: true }).fill(words)
  await click('Add idea')
  await click('Stop')
  await expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
  await click('Back to the island')
  await click('Parent Mode')

  async function unlock() {
    await pin.fill(testPin)
    const started = Date.now()
    const [login] = await Promise.all([page.waitForResponse('**/api/parent/login'), click('Unlock')])
    expect(login.status()).toBe(200)
    await expect(history).toHaveCount(1)
    const { validForMs, token } = await login.json()
    expect(typeof token).toBe('string')
    return { deadline: started + validForMs, token }
  }

  async function leaveAndReturn({ deadline, token }: { deadline: number; token: string }) {
    // A normal reload would also hide the private tools. Require the original
    // document to have been restored from memory by browser history.
    await page.evaluate(() => {
      delete document.documentElement.dataset.restored
      window.addEventListener(
        'pageshow',
        (event) => {
          document.documentElement.dataset.restored = String(event.persisted)
        },
        { once: true },
      )
    })
    await page.goto('/?history-check')
    await expect(button('Parent Mode')).toBeVisible()
    // The keepalive logout should reach the local Worker while the original
    // page is frozen. Check only status codes, never log the fixture credential.
    await expect
      .poll(async () => {
        const reply = await request.get('/api/parent/family?page=0', { headers: { 'X-Parent': token } })
        return reply.status()
      })
      .toBe(403)
    await page.evaluate(() => window.history.back())
    await expect(page.locator('html')).toHaveAttribute('data-restored', 'true')
    await expect(pin).toBeVisible()
    await expect(pin).toHaveValue('')
    await expect(page.locator('body')).not.toContainText(words)
    await expect(page.locator('body')).not.toContainText('Private history fixture')
    await expect(history).toHaveCount(0)
    await expect(preview).toHaveCount(0)
    await expect(button('Download')).toHaveCount(0)
    await expect(button('Family data')).toHaveCount(0)
    expect(Date.now()).toBeLessThan(deadline)
  }

  const first = await unlock()
  await expect(page.locator('body')).toContainText('Private history fixture')
  await leaveAndReturn(first)
  const second = await unlock()
  await click('Family data')
  await click('Prepare backup')
  await expect(preview).toContainText(words)
  await expect(button('Download')).toBeEnabled()
  await leaveAndReturn(second)
  await unlock()
  await history.click()
  await expect(page.locator('main')).toContainText(words)
})
