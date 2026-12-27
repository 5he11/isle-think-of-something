import { expect, test } from '@playwright/test'
import { axe, inspectLayout } from './layout'
import { freshFamily, testPin } from './fixture'

test('T50 Parent Mode keeps keyboard focus and separates unknown counts from zero', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const press = (name: string | RegExp) => button(name).press('Enter')
  const count = (name: string | RegExp) => page.getByRole('spinbutton', { name })
  await page.addInitScript({ path: axe })
  await page.goto('/')
  await press('Start a visit')
  await press(/^Idea Basket/)
  await press(/^Story /)
  await press('Draw a topic')
  await press('Some')
  for (const [i, idea] of ['a kitten', 'a little cat'].entries()) {
    await page.getByLabel('Idea', { exact: true }).fill(idea)
    await press(i ? 'Add another idea' : 'Add idea')
  }
  await press('Stop')
  await expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
  await press('Back to the island')
  await press('Parent Mode')
  await page.getByLabel('Parent PIN').fill(testPin)
  await press('Unlock')

  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push(new URL(r.url()).pathname)
  })
  const history = page.locator('.history button').first()
  await expect(history).toBeVisible()
  await inspectLayout(page, 'Round history')
  await history.press('Enter')
  const { prompt_text } = (await family.read()).rounds[0]
  await expect(page.getByRole('heading', { name: prompt_text })).toBeFocused()
  const grouping = page.getByText('Review similar ideas', { exact: true })
  await grouping.press('Enter')
  await expect(grouping).toHaveAccessibleDescription(/2 child fragments.*2 exact distinct/)
  await inspectLayout(page, 'Distinct counts')
  await page.getByRole('checkbox', { name: /a kitten/ }).press('Space')
  await expect(button('Group selected ideas')).toBeDisabled()
  await page.getByRole('checkbox', { name: /a little cat/ }).press('Space')
  await press('Group selected ideas')
  const undo = button('Ungroup and edit group 1')
  await expect(undo).toBeFocused()
  await expect(undo).toHaveAccessibleDescription(/a kitten.*a little cat/)
  await inspectLayout(page, 'Grouped ideas')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('checkbox', { name: /a kitten/ })).toBeFocused()

  const adult = count('Adult content ideas given')
  await adult.fill('-1')
  await press('Save observations')
  await expect(adult).toBeFocused()
  await expect(adult).toHaveAccessibleDescription(/whole number/)
  await adult.fill('0')
  const paper = page.getByText('Writing on paper', { exact: true })
  await paper.press('Enter')
  const prompts = count('Adult content prompts')
  await prompts.fill('1.5')
  await paper.press('Enter')
  await press('Save observations')
  await expect(prompts).toBeFocused()
  await expect(prompts).toHaveAccessibleDescription(/whole number/)
  await inspectLayout(page, 'Invalid count in paper details')
  expect(writes).toEqual([])
  await prompts.fill('')
  await press('Save observations')
  await expect(page.getByText('Observations saved.', { exact: true })).toBeFocused()
  await inspectLayout(page, 'Observation saved')
  await press('All rounds')
  await expect(history).toBeFocused()
  const saved = (await family.read()).rounds[0]
  expect(saved.assistance.adult_content_ideas_given).toBe(0)
  expect(saved.optional_offline_writing.adult_content_prompts_count).toBeNull()
  expect(writes).toEqual(['/api/parent/observe'])

  await press('Settings')
  const threshold = count(/Topic access difficulties/)
  for (const invalid of ['', '1', '21']) {
    await threshold.fill(invalid)
    await press('Save all settings')
    await expect(threshold).toBeFocused()
    await expect(threshold).toHaveAccessibleDescription(/2 to 20/)
  }
  expect(writes).toEqual(['/api/parent/observe'])
  await inspectLayout(page, 'Starting support')
  await threshold.fill('12')
  await press('Save all settings')
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
  expect((await family.read()).settings.inaccessible_threshold).toBe(12)

  await press('Paper')
  await page.getByLabel('Date', { exact: true }).fill('2026-01-15')
  await page.getByLabel('Topic', { exact: true }).fill('A small sail')
  const notes = count('Child-generated planning notes')
  await notes.pressSequentially('-')
  await press('Save paper observation')
  await expect(notes).toBeFocused()
  await expect(notes).toHaveAccessibleDescription(/whole number/)
  expect(writes).not.toContain('/api/parent/paper')
  await inspectLayout(page, 'Standalone paper observation')
  await notes.fill('2')
  await press('Save paper observation')
  await expect(page.getByText('2026-01-15 · A small sail')).toBeVisible()
  expect((await family.read()).paper?.[0].writing.child_generated_plan_notes).toBe(2)
})
