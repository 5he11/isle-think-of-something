import { expect, test, type Locator } from '@playwright/test'
import { freshFamily } from './fixture'

test('T50 enlarged text fits a narrow screen and Tab in either direction keeps the draft visible', async ({
  page,
  request,
  baseURL,
}) => {
  await freshFamily(request, baseURL, { reduced_motion: true })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  async function resize(width: number, height: number, fontSize: number) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async (size) => {
      document.documentElement.style.fontSize = size + 'px'
      await document.fonts.ready
    }, fontSize)
  }
  async function fits(label: string) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow, label).toBeLessThanOrEqual(1)
  }
  async function uncovered(target: Locator, label: string) {
    await expect(target).toBeFocused()
    // Wait for the browser's focus scroll. A locator click would move the target.
    await expect
      .poll(
        () =>
          target.evaluate((field) => {
            const box = field.getBoundingClientRect()
            const bar = document.querySelector('main nav')!.getBoundingClientRect()
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
            return (
              bar.top >= -1 && box.top >= bar.bottom && box.bottom <= innerHeight && field.contains(hit)
            )
          }),
        { message: label },
      )
      .toBe(true)
  }

  await page.goto('/')
  await expect(button('Start a visit')).toBeVisible()
  await resize(320, 460, 34)
  await fits('Harbour at 200% text size')
  for (const name of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic', 'Lots']) {
    await button(name).click()
    await fits('After ' + name)
  }

  const draft = page.getByRole('textbox', { name: 'Idea', exact: true })
  await expect(draft).toBeVisible()
  await fits('Idea form')
  await draft.fill('a shell')
  for (const [width, height, size] of [
    [320, 460, 34],
    [390, 500, 34],
    [720, 424, 34],
    [568, 214, 22],
  ]) {
    const label = width + '×' + height + ', ' + size + 'px'
    await resize(width, height, size)
    await fits(label)
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('combobox')).toBeFocused()
    await page.keyboard.press('Tab')
    await uncovered(draft, 'Tab at ' + label)
    await page.keyboard.press('Tab')
    await uncovered(button('Add idea'), 'Add idea at ' + label)
    await page.keyboard.press('Shift+Tab')
    await uncovered(draft, 'Shift+Tab at ' + label)
    await expect(draft).toHaveValue('a shell')
    await expect(button('Stop')).toBeInViewport({ ratio: 0.99 })
  }
  await button('Stop').click()
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
})
