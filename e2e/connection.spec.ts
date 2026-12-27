import { expect, test, type Locator, type Page } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

test.use({ hasTouch: true, viewport: { width: 640, height: 320 } })

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

// A locator tap would scroll the exit back into view, masking a missing sticky control.
async function centre(target: Locator) {
  await expect(target).toBeInViewport({ ratio: 0.99 })
  const point = await target.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect()
    const x = left + width / 2
    const y = top + height / 2
    return { x, y, hit: el.contains(document.elementFromPoint(x, y)) }
  })
  expect(point.hit).toBe(true)
  return point
}

async function tapStop(page: Page) {
  const { x, y } = await centre(button(page, 'Stop'))
  await page.touchscreen.tap(x, y)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
}

test('T06 T50 Stop stays reachable after tabbing to Retry at double text size', async ({ page }) => {
  await page.route('**/api/game', (route) => route.fulfill({ status: 503, json: { error: 'Offline' } }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connection needed' })).toBeFocused()
  await page.evaluate(async () => {
    const root = document.documentElement
    root.style.fontSize = 2 * parseFloat(getComputedStyle(root).fontSize) + 'px'
    await document.fonts.ready
  })
  const retry = button(page, 'Retry')
  for (let tab = 0; tab < 4; tab++) {
    await page.keyboard.press('Tab')
    if (await retry.evaluate((el) => el === document.activeElement)) break
  }
  await expect(retry).toBeFocused()
  await centre(retry)
  await tapStop(page)
})

test('T06 T50 Stop stays reachable below expanded save help during loading and connection failure', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  const click = (name: string | RegExp) => button(page, name).click()
  const saved = page.getByText('Your ideas are saved.', { exact: true })
  await page.goto('/')
  for (const name of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic', 'Some']) await click(name)
  await expect(saved).toBeVisible()
  await page.route('**/api/checkpoint', (route) =>
    route.fulfill({ status: 503, json: { error: 'Storage unavailable.' } }),
  )
  await page.getByLabel('Idea', { exact: true }).fill('a paper bird')
  await click('Add idea')
  await click('Stop')
  await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
  await click('Back to the island')
  await click('Parent Mode')
  await page.getByLabel('Parent PIN', { exact: true }).fill(testPin)
  await click('Unlock')

  async function stopWithHelpOpen() {
    const message = page.getByText(/Storage unavailable\./)
    if (!(await message.isVisible())) await page.getByText('Save help for a grown-up').click()
    await expect(message).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await centre(button(page, 'Retry save'))
    await tapStop(page)
  }

  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/game', async (route) => {
    await hold
    await route.fulfill({ status: 503, json: { error: 'Offline' } })
  })
  try {
    await click('Lock and exit')
    await expect(page.getByRole('heading', { name: 'Opening the harbour…' })).toBeVisible()
    await stopWithHelpOpen()
  } finally {
    release()
  }
  await click('Back to the harbour')
  await expect(page.getByRole('heading', { name: 'Connection needed' })).toBeVisible()
  await stopWithHelpOpen()
  await page.unroute('**/api/checkpoint')
  await click('Retry save')
  await expect(saved).toBeVisible()
  const { rounds } = await family.read()
  expect(rounds).toHaveLength(1)
  expect(rounds[0].stage).toBe('STOPPED')
  expect(rounds[0].raw_ideas.map((idea) => idea.text)).toEqual(['a paper bird'])
})
