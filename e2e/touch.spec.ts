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
