import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { chromiumExecutable } from './chromium'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test, type Page } from '@playwright/test'
import { axe, inspectLayout } from './layout'
import { freshFamily } from './fixture'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
// The time in this synthetic idea belongs to the child, including when it
// becomes part of the accessible name of a selection button.
const childIdea = 'a striped sail at 12:30'
const timingDisclosures = [
  /\b(?:timer|stopwatch|count[ -]?down|deadline|elapsed|time (?:left|remaining|limit|spent|taken|is up)|time’s up|time's up|remaining time|finish by)\b/i,
  /\b\d{1,3}:\d\d(?::\d\d)?\b/,
  /\b\d+(?:[.,]\d+)?\s*(?:milliseconds?|ms|s|secs?|seconds?|m|mins?|minutes?|h|hours?)\b/i,
  /\b(?:seconds?|minutes?|hours?) (?:left|remaining|to go)\b/i,
]

// Inspect both the rendered page and Chromium's computed accessibility tree.
// Plain text alone misses a named timer or a description on an icon.
async function timerCheck(page: Page) {
  const session = await page.context().newCDPSession(page)
  return async (step: string) => {
    const [{ nodes }, visible] = await Promise.all([
      session.send('Accessibility.getFullAXTree'),
      page.locator('body').innerText(),
    ])
    const exposed = nodes.filter((node) => !node.ignored && node.role?.value !== 'InlineTextBox')
    expect
      .soft(
        exposed.some((node) => node.role?.value === 'timer'),
        step,
      )
      .toBe(false)
    const labels = exposed.flatMap((node) => [
      node.name?.value,
      node.description?.value,
      node.value?.value,
      node.properties?.find((prop) => prop.name === 'valuetext')?.value.value,
    ])
    const leaked = [visible, ...labels]
      .filter((label): label is string => typeof label === 'string')
      .map((label) => label.toLowerCase().replace(/\s+/g, ' ').replaceAll(childIdea, ''))
      .filter((label) => timingDisclosures.some((pattern) => pattern.test(label)))
    expect.soft(leaked, step).toEqual([])
  }
}

test('T04 T50 T51 child screens fit narrow, large-text, tablet and landscape views', async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(180000)
  const family = await freshFamily(request, baseURL, {
    paper_enabled: true,
    reduced_motion: true,
    timing_enabled: true,
  })
  await page.addInitScript({ path: axe })
  const checkTimers = await timerCheck(page)
  const inspect = async (step: string) => {
    await inspectLayout(page, step)
    await checkTimers(step)
  }
  const click = (name: string | RegExp) => button(page, name).click()
  for (const [width, height] of [
    [320, 740],
    [390, 844],
    [720, 960],
    [1080, 720],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(button(page, 'Start a visit')).toBeVisible()
    await inspect('Harbour ' + width)
    await click('Explore')
    await inspect('Explore ' + width)
    await click('Explore')
    await click('Explorer Book')
    await inspect('Book ' + width)
    for (const mode of ['Idea Basket', 'Story Portal', 'Change Lab']) {
      const check = (screen: string) => inspect(mode + ' / ' + width + ' / ' + screen)
      await click('Start a visit')
      await check('mode')
      await click(new RegExp('^' + mode))
      if (mode === 'Idea Basket') {
        await check('genre')
        await click(/^Story /)
      }
      await check('topic')
      await click('Draw a topic')
      await check('familiarity')
      await click('Some')
      if (mode !== 'Idea Basket') {
        await check('character')
        await click('An observer')
        await click('Use this character')
      }
      await check('generation')
      await click('Need a clue')
      await check('clue')
      const words = page.getByLabel('Idea', { exact: true })
      await words.fill(childIdea)
      await click('Add idea')
      await click("I'm done for now")
      await check('choose')
      await click('Surprise me')
      await check('stretch')
      await click('Finish without stretching')
      await check('paper')
      await click('Yes, quiet time')
      await check('quiet')
      if (width === 320 && mode === 'Idea Basket') {
        await click('Finish')
        await expect(button(page, 'Choose later')).toBeVisible()
        await check('reveal')
        await click('Choose later')
      } else {
        await click('Stop')
        await expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
        await check('stopped')
        await click('Back to the island')
      }
    }
  }
  // Text-only zoom is separate from viewport reflow and from full browser zoom.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '34px'
  })
  await inspect('Harbour at double text size')
  await click('Start a visit')
  await inspect('Modes at double text size')
  await click('Stop')
  await inspect('Stopped at double text size')
  // Prove that the absence of a display wasn't caused by recording being off.
  const { rounds } = await family.read()
  expect(rounds.some((r) => r.timing.enabled && r.timing.first_idea_latency_ms !== null)).toBe(true)
})

test('T04 T06 T50 Stop stays visible and usable at 200% browser zoom', async ({ request, baseURL }) => {
  await freshFamily(request, baseURL, { paper_enabled: true, reduced_motion: true, timing_enabled: true })
  const root = await mkdtemp(join(tmpdir(), 'isle-zoom-'))
  try {
    // Chromium stores page zoom as a power of 1.2. Use a throwaway profile
    // and an unscaled screen to distinguish browser zoom from higher DPI.
    const zoom = Math.log(2) / Math.log(1.2)
    await mkdir(join(root, 'Default'))
    await writeFile(
      join(root, 'Default', 'Preferences'),
      JSON.stringify({ partition: { default_zoom_level: { x: zoom } } }),
    )
    const context = await chromium.launchPersistentContext(root, {
      executablePath: chromiumExecutable(),
      baseURL,
      headless: true,
      viewport: null,
      args: ['--window-size=1280,840', '--force-device-scale-factor=1'],
    })
    try {
      const p = await context.newPage()
      const click = (name: string | RegExp) => button(p, name).click({ timeout: 7500 })
      const stop = button(p, 'Stop')
      const checkTimers = await timerCheck(p)
      const check = async (stage: string) => {
        await p.evaluate(async () => {
          await document.fonts.ready
          window.scrollTo(0, document.documentElement.scrollHeight)
        })
        await expect(stop, stage).toBeInViewport({ ratio: 1 })
        await checkTimers(stage)
        expect(
          await stop.evaluate((b) => {
            const r = b.getBoundingClientRect()
            return {
              width: document.documentElement.scrollWidth <= innerWidth + 1,
              reachable: b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
            }
          }),
          stage,
        ).toEqual({ width: true, reachable: true })
      }
      await p.goto('/')
      await expect(button(p, 'Start a visit')).toBeVisible()
      // The profile doubles page zoom on a 1x display. Edge reserves part of
      // the outer window for its own UI, so the content can be narrower.
      const metrics = await p.evaluate(() => ({ outerWidth, innerWidth, devicePixelRatio }))
      expect(metrics.outerWidth).toBe(1280)
      expect(metrics.devicePixelRatio).toBe(2)
      expect(metrics.innerWidth).toBeLessThanOrEqual(metrics.outerWidth / 2)
      await check('Harbour')
      for (const mode of ['Idea Basket', 'Story Portal', 'Change Lab']) {
        await click('Start a visit')
        await check('Mode selection')
        await click(new RegExp('^' + mode))
        if (mode === 'Idea Basket') {
          await check('Genre selection')
          await click(/^Story /)
        }
        await click('Draw a topic')
        await check(mode + ' topic')
        await click('Some')
        if (mode !== 'Idea Basket') {
          await click('An observer')
          await click('Use this character')
        }
        await click('Need a clue')
        await check(mode + ' clue')
        await click('Back to ideas')
        const idea = p.getByRole('textbox', { name: 'Idea', exact: true })
        await expect(idea).toBeFocused()
        await expect(idea).toBeInViewport()
        await idea.fill(childIdea)
        await click('Add idea')
        await click("I'm done for now")
        await check(mode + ' choice')
        await click('Surprise me')
        await click('Finish without stretching')
        await click('Yes, quiet time')
        await check(mode + ' quiet writing')
        await click('Stop')
        await expect(p.getByRole('heading', { name: 'Stopped.' })).toBeFocused()
        await expect(p.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
        await click('Back to the island')
      }
      // Three visits unlock both pools. Cover the longer option at 200%
      // and verify the sticky exit bar leaves keyboard choices usable.
      await click('Decorate')
      await click('Garden path')
      await check('Garden path choices')
      const path = button(p, 'Wooden boards')
      await p.keyboard.press('Tab')
      await expect(button(p, 'Stone circles')).toBeFocused()
      await p.keyboard.press('Tab')
      await expect(path).toBeFocused()
      await expect(path).toBeInViewport({ ratio: 1 })
      await p.keyboard.press('Enter')
      await click('Decorate')
      await expect(button(p, 'Garden path · Wooden boards')).toBeVisible()
      await click('Flag symbol')
      await check('Flag choices')
      await stop.press('Enter')
      await expect(p.getByRole('heading', { name: 'Stopped.' })).toBeFocused()
    } finally {
      await context.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test.describe('Tablet zoom', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 768, height: 1024 } })
  test('T50 typing uncovers the draft after a pan at 200% pinch zoom', async ({
    page,
    request,
    baseURL,
  }) => {
    await freshFamily(request, baseURL, { reduced_motion: true })
    await page.goto('/')
    for (const name of ['Start a visit', /^Change Lab/, 'Draw a topic', 'Some', 'Skip character'])
      await button(page, name).tap()
    const draft = page.getByRole('textbox', { name: 'Idea', exact: true })
    await draft.tap()
    await page.keyboard.insertText('a paper')
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
    await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBe(2)

    // Pan over the draft without moving focus. The document itself cannot
    // scroll, leaving only the browser's zoomed visual viewport free to move.
    for (let step = 0; step <= 16; step++) {
      await session.send('Input.dispatchTouchEvent', {
        type: step ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: 9, y: 500 - 31 * step }],
      })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect
      .poll(() =>
        draft.evaluate(
          (el) =>
            el.getBoundingClientRect().top <
            document.querySelector('main nav')!.getBoundingClientRect().bottom,
        ),
      )
      .toBe(true)
    await expect(draft).toBeFocused()
    await page.keyboard.insertText(' kite')
    await expect(draft).toHaveValue('a paper kite')
    await expect
      .poll(() =>
        draft.evaluate((el) => {
          const box = el.getBoundingClientRect()
          const bar = document.querySelector('main nav')!.getBoundingClientRect()
          const view = visualViewport!
          return (
            scrollY === 0 &&
            view.scale === 2 &&
            bar.top >= view.offsetTop - 1 &&
            box.top >= bar.bottom &&
            box.bottom <= view.offsetTop + view.height
          )
        }),
      )
      .toBe(true)
    const stop = await button(page, 'Stop').evaluate((el) => {
      const box = el.getBoundingClientRect()
      const view = visualViewport!
      return { x: box.left + box.width / 2 - view.offsetLeft, y: box.top + box.height / 2 - view.offsetTop }
    })
    await page.touchscreen.tap(stop.x, stop.y)
    await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  })
})
