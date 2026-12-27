import { expect, test, type Locator } from '@playwright/test'
import { freshFamily } from './fixture'

test('T50 keyboard focus follows the topic, Help, a paged choice, quiet time and Stop', async ({
  page,
  request,
  baseURL,
}) => {
  await freshFamily(request, baseURL, { paper_enabled: true })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const heading = page.getByRole('heading', { level: 1 })
  const press = (key: string) => page.keyboard.press(key)
  // Move through the browser's own tab order, never by calling focus().
  async function reach(target: Locator, backwards = false) {
    await expect(target).toBeVisible()
    for (let i = 0; i < 16; i++) {
      if (await target.evaluate((el) => document.activeElement === el)) return
      await press(backwards ? 'Shift+Tab' : 'Tab')
    }
    await expect(target).toBeFocused()
  }
  async function choose(name: string | RegExp, backwards = false) {
    await reach(button(name), backwards)
    await press('Enter')
  }

  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: 640, height: 320 })
  await page.goto('/')
  await choose('Explore')
  await expect(page.getByRole('heading', { name: 'Explore' })).toBeFocused()
  // Reverse through the panel in short landscape. A focused control can
  // still be hidden under the sticky Parent Mode and Stop buttons.
  const panel = page.getByRole('region', { name: 'Explore' })
  await reach(panel.getByText('Plot Twist Point'))
  for (const target of [panel.getByText('The Think Tank'), panel.getByText('Harbour'), button('Close')]) {
    await press('Shift+Tab')
    await expect(target).toBeFocused()
    expect(
      await target.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }),
    ).toBe(true)
  }
  await press('Escape')
  await expect(button('Explore')).toBeFocused()
  await page.setViewportSize(viewport)
  await choose('Start a visit', true)
  await choose(/^Idea Basket/)
  await choose(/^Story /)
  await choose('Other topics')
  await expect(button(/ (Explore|Imagine)$/).first()).toBeFocused()
  await press('Enter')
  await expect(heading).toBeFocused()
  await expect(heading).toHaveAccessibleName('Idea Basket')
  await expect(heading).toHaveAccessibleDescription(/.+How much do you know about this topic\?$/)
  await expect(page.getByRole('img', { name: 'Story' })).toBeVisible()

  await choose('Help', true)
  const firstClue = page.getByText(/Who is in the story\?/)
  await expect(firstClue).toBeFocused()
  await expect(firstClue).toHaveAccessibleDescription('Explorers use clues when they want them.')
  await press('Tab')
  await expect(button('Close help')).toBeFocused()
  await press('Enter')
  await expect(button('Help')).toBeFocused()
  await choose('Some')

  const idea = page.getByRole('textbox', { name: 'Idea', exact: true })
  await reach(idea)
  await expect(idea).toHaveAccessibleDescription('One word is enough.')
  await page.keyboard.type('a shell')
  await choose('Need a clue', true)
  await expect(firstClue).toBeFocused()
  await choose('Next clue')
  await expect(page.getByText(/What do they want to do\?/)).toBeFocused()
  await choose('Back to ideas')
  await expect(idea).toBeFocused()
  await expect(idea).toHaveValue('a shell')
  await choose('Add idea')
  for (const words of ['sand', 'a wave', 'a sail']) {
    await expect(idea).toBeFocused()
    await page.keyboard.type(words)
    await choose('Add another idea')
  }
  await choose("I'm done for now")
  await choose('Show other ideas')
  await expect(button('a sail Pick this')).toBeFocused()
  await press('Enter')
  await expect(heading).toBeFocused()
  await expect(heading).toHaveAccessibleName('A little stretch?')
  await choose('Finish without stretching')
  await choose('Yes, quiet time')
  await expect(heading).toHaveAccessibleName('Quiet time')
  await expect(heading).toBeFocused()
  await press('Tab')
  await expect(button('Finish')).toBeFocused()
  await choose('Stop', true)
  await expect(heading).toHaveAccessibleName('Stopped.')
  await expect(heading).toBeFocused()
  await press('Tab')
  await expect(button('Back to the island')).toBeFocused()
})
