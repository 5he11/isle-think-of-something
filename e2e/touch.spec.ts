import { expect, test, type Locator } from '@playwright/test'
import { freshFamily } from './fixture'

test.use({
  hasTouch: true,
  isMobile: async ({ browserName }, use) => use(browserName !== 'firefox'),
})

// Hit-test in place. A locator tap could otherwise scroll a covered exit into view.
async function centre(target: Locator) {
  await expect(target).toBeInViewport({ ratio: 0.99 })
  const point = await target.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect()
    const x = left + width / 2
    const y = top + height / 2
    return { x, y, size: Math.min(width, height), hit: el.contains(document.elementFromPoint(x, y)) }
  })
  expect(point.hit).toBe(true)
  expect(point.size).toBeGreaterThanOrEqual(44)
  return point
}

test('T06 T50 touch Stop works over open Help and while editing in short landscape', async ({
  page,
  request,
  baseURL,
  browserName,
}) => {
  const family = await freshFamily(request, baseURL, { reduced_motion: true })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const tap = (name: string | RegExp) => button(name).tap()
  async function stop() {
    const { x, y } = await centre(button('Stop'))
    await page.touchscreen.tap(x, y)
    await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/badge|flag|another round|keep playing/i)
  }

  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/')
  await tap('Start a visit')
  await tap('Help')
  await expect(page.getByRole('complementary', { name: 'Help' })).toBeVisible()
  await stop()
  await tap('Back to the island')
  await tap('Start a visit')
  await tap(/^Story Portal/)
  await tap('Draw a topic')
  await tap('Some')

  await page.setViewportSize({ width: 640, height: 320 })
  await tap('An observer')
  await expect(button('An observer')).toHaveAttribute('aria-pressed', 'true')
  // Selection must still have a visible tick when colours are overridden.
  if (browserName === 'chromium') await page.emulateMedia({ forcedColors: 'active' })
  const hasTick = (target: Locator) =>
    target.evaluate((el) => {
      const tick = getComputedStyle(el, '::before')
      return (
        tick.content !== 'none' &&
        tick.visibility === 'visible' &&
        parseFloat(tick.borderRightWidth) > 0 &&
        parseFloat(tick.borderBottomWidth) > 0
      )
    })
  expect(await hasTick(button('An observer'))).toBe(true)
  expect(await hasTick(button('A child'))).toBe(false)
  if (browserName === 'chromium') await page.emulateMedia({ forcedColors: 'none' })
  await tap('Use this character')
  await tap('Need a clue')
  await tap('Back to ideas')
  const idea = page.getByRole('textbox', { name: 'Idea', exact: true })
  await expect(idea).toBeFocused()
  await page.keyboard.insertText('a paper boat')
  await tap('Add idea')
  await expect(page.getByText('Your ideas are saved.')).toBeVisible()

  // Model the space remaining above a keyboard. No native keyboard is opened.
  await page.setViewportSize({ width: 640, height: 216 })
  await idea.tap()
  await page.keyboard.insertText('still in the box')
  await expect(idea).toBeFocused()
  await expect(idea).toHaveValue('still in the box')
  await centre(idea)
  await stop()
  await expect(page.getByText('Your ideas are saved.')).toBeVisible()
  const { rounds } = await family.read()
  expect(rounds).toHaveLength(1)
  expect(rounds[0].stage).toBe('STOPPED')
  expect(rounds[0].raw_ideas.map((i) => i.text)).toEqual(['a paper boat'])
})

test('T06 T50 typing after a keyboard pan keeps the draft and Stop in view', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { reduced_motion: true })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const draft = page.getByRole('textbox', { name: 'Idea', exact: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  for (const name of ['Start a visit', /^Change Lab/, 'Draw a topic', 'Some', 'Skip character'])
    await button(name).tap()
  await draft.tap()
  await page.keyboard.insertText('a paper')
  await button('Help').tap()
  await button('Back to ideas').tap()
  await expect(draft).toBeFocused()
  await expect(draft).toHaveValue('a paper')

  await page.setViewportSize({ width: 844, height: 390 })
  await draft.tap()
  // Model a keyboard covering the layout, followed by a separate browser pan.
  // Only the visible bounds are simulated. Let the real layout and hit tests run.
  await page.evaluate(async () => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', { value: 200, configurable: true })
    viewport.dispatchEvent(new Event('resize'))
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    Object.defineProperty(viewport, 'offsetTop', { value: 190, configurable: true })
    viewport.dispatchEvent(new Event('scroll'))
  })
  await page.keyboard.insertText(' kite')
  await expect(draft).toBeFocused()
  await expect(draft).toHaveValue('a paper kite')
  await expect
    .poll(() =>
      draft.evaluate((field) => {
        const bar = document.querySelector('main nav')!.getBoundingClientRect()
        const box = field.getBoundingClientRect()
        const viewport = window.visualViewport!
        return (
          bar.top >= viewport.offsetTop &&
          box.top >= bar.bottom &&
          box.bottom <= viewport.offsetTop + viewport.height
        )
      }),
    )
    .toBe(true)
  await centre(draft)
  const { x, y } = await centre(button('Stop'))
  await page.touchscreen.tap(x, y)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await expect(page.getByText('Your ideas are saved.')).toBeVisible()
  expect((await family.read()).rounds).toMatchObject([{ stage: 'STOPPED', raw_ideas: [] }])
})

test('T50 rapid touch entry keeps focus and exact words across a delayed checkpoint', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const idea = page.getByRole('textbox', { name: 'Idea', exact: true })
  const words = '  A paper bird on a green sail  '
  await page.setViewportSize({ width: 820, height: 1180 })
  await page.goto('/')
  for (const name of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic']) await button(name).tap()

  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  let held = false
  await page.route('**/api/checkpoint', async (route) => {
    if (held || route.request().postDataJSON().round.stage !== 'GENERATION') return route.continue()
    const response = await route.fetch()
    held = true
    await hold
    await route.fulfill({ response })
  })
  try {
    // Start typing immediately, without waiting for heading focus or a save.
    await button('Lots').tap()
    await idea.tap()
    await page.keyboard.insertText(words)
    await expect.poll(() => held).toBe(true)
    await expect(idea).toHaveValue(words)
  } finally {
    release()
  }
  await expect(page.getByText('These words are still in the box.')).toBeVisible()
  await expect(idea).toBeFocused()
  await expect(idea).toHaveValue(words)
  await expect(button('Add idea')).toBeEnabled()
  await button('Add idea').tap()
  await button('Stop').tap()
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await expect(page.getByText('Your ideas are saved.')).toBeVisible()
  const { rounds } = await family.read()
  expect(rounds).toHaveLength(1)
  expect(rounds[0].stage).toBe('STOPPED')
  expect(rounds[0].raw_ideas.map((i) => i.text)).toEqual([words])
})

test('T06 T50 Stop stays tappable at the bottom of expanded save help', async ({
  page,
  request,
  baseURL,
}) => {
  await freshFamily(request, baseURL, { reduced_motion: true })
  await page.route('**/api/checkpoint', (route) =>
    route.fulfill({ status: 503, json: { error: 'Storage limit reached.' } }),
  )
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  await page.setViewportSize({ width: 640, height: 320 })
  await page.goto('/')
  for (const name of ['Start a visit', /^Story Portal/, 'Draw a topic']) await button(name).tap()
  await page.getByText('Save help for a grown-up').tap()
  await expect(page.getByText(/Storage limit reached/)).toBeVisible()
  await page.setViewportSize({ width: 640, height: 216 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await centre(button('Retry save'))
  const { x, y } = await centre(button('Stop'))
  await page.touchscreen.tap(x, y)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await expect(page.getByText('Not saved yet.')).toBeVisible()
})
