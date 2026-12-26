import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import type { AxeResults } from 'axe-core'
import { freshFamily } from './fixture'

const axe = fileURLToPath(import.meta.resolve('axe-core/axe.min.js'))
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
// Axe is a test-only dependency. No script or external resource is added to the deployed Worker.
async function inspect(page: Page, step: string) {
  const findings = await page.evaluate(async () => {
    await document.fonts.ready
    const scanner = window as unknown as {
      axe: { run: (root: Document, options: unknown) => Promise<AxeResults> }
    }
    const result = await scanner.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    const small = [...document.querySelectorAll('button')].filter(
      (b) => b.getClientRects().length && (b.offsetWidth < 40 || b.offsetHeight < 40),
    )
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      small: small.map((b) => b.textContent),
      violations: result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    }
  })
  expect.soft(findings, step).toEqual({ overflow: false, small: [], violations: [] })
}

test('T04 T50 T51 child screens fit narrow, large-text, tablet and landscape views', async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(180000)
  await freshFamily(request, baseURL, { paper_enabled: true, reduced_motion: true })
  await page.addInitScript({ path: axe })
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
    await inspect(page, 'Harbour ' + width)
    await click('Explore')
    await inspect(page, 'Explore ' + width)
    await click('Explore')
    await click('Explorer Book')
    await inspect(page, 'Book ' + width)
    for (const mode of ['Idea Basket', 'Story Portal', 'Change Lab']) {
      const check = (screen: string) => inspect(page, mode + ' / ' + width + ' / ' + screen)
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
      await words.fill('a striped sail')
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
  await inspect(page, 'Harbour at double text size')
  await click('Start a visit')
  await inspect(page, 'Modes at double text size')
  await click('Stop')
  await inspect(page, 'Stopped at double text size')
})
