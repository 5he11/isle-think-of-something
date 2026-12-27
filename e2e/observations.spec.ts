import { expect, test, type Page } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

async function unlock(page: Page) {
  await button(page, 'Parent Mode').click()
  await page.getByLabel('Parent PIN', { exact: true }).fill(testPin)
  await button(page, 'Unlock').click()
  await expect(button(page, 'Paper')).toBeVisible()
}

test('C05 T40 paper retries survive a lost reply and a failed refresh without adding extra observations', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await page.goto('/')
  await unlock(page)
  await button(page, 'Paper').click()
  const topic = page.getByLabel('Topic', { exact: true })
  const count = page.getByRole('spinbutton', { name: 'Adult content prompts' })
  const date = page.getByLabel('Date', { exact: true })
  const save = button(page, 'Save paper observation')
  async function fill() {
    await topic.fill('A blue kite')
    await date.fill('2026-01-12')
    await count.fill('0')
  }
  const ids: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/parent/paper')) ids.push(request.postDataJSON().observation_id)
  })
  await fill()
  // D1 commits the first request, but its acknowledgement never reaches the browser.
  await page.route(
    '**/api/parent/paper',
    async (route) => {
      expect((await route.fetch()).status()).toBe(200)
      await route.abort('failed')
    },
    { times: 1 },
  )
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Save not confirmed')
  await expect(topic).toHaveValue('A blue kite')
  await expect(count).toHaveValue('0')
  const first = (await family.read()).paper
  expect(first).toHaveLength(1)
  expect(first?.[0].observation_id).toBeTruthy()
  expect(first?.[0].writing.adult_content_prompts_count).toBe(0)
  expect(first?.[0].writing.child_generated_plan_notes).toBeNull()

  // Replaying the write succeeds, but this time only the history read fails.
  await page.route('**/api/parent/family?*', (route) => route.abort('failed'), { times: 1 })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Saved. History could not be refreshed.')
  await expect(topic).toBeDisabled()
  await expect(count).toBeDisabled()
  expect(ids).toEqual([first?.[0].observation_id, first?.[0].observation_id])
  await button(page, 'Refresh history').click()
  await expect(topic).toBeEnabled()
  await expect(topic).toHaveValue('')
  const entry = page.getByText('2026-01-12 · A blue kite', { exact: true })
  await expect(entry).toHaveCount(1)
  expect(ids).toHaveLength(2)
  expect((await family.read()).paper).toEqual(first)

  // A deliberate new observation may have identical answers.
  await fill()
  await save.click()
  await expect(entry).toHaveCount(2)
  expect(ids).toHaveLength(3)
  expect(ids[2]).not.toBe(ids[0])
  expect((await family.read()).paper).toHaveLength(2)
})

test('C02 T37 T50 a slow observation save locks the submitted fields and keeps recorded help', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await page.goto('/')
  for (const name of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic', 'Some'])
    await button(page, name).click()
  await page.getByLabel('Who is typing?').selectOption('content')
  await page.getByLabel('Idea', { exact: true }).fill('A paper boat')
  await button(page, 'Record grown-up help').click()
  await button(page, 'Stop').click()
  await expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
  await button(page, 'Back to the island').click()
  await unlock(page)
  await page.locator('.history button').first().click()
  const ideas = page.getByRole('spinbutton', { name: 'Adult content ideas given' })
  const note = page.getByRole('textbox', { name: 'Parent observation', exact: true })
  const save = button(page, 'Save observations')
  await expect(ideas).toHaveValue('1')
  await expect(ideas).toHaveAccessibleDescription(/Minimum 1/)
  await ideas.fill('0')
  await save.click()
  await expect(ideas).toBeFocused()
  await expect(ideas).toHaveAccessibleDescription(/1 or more/)
  await ideas.fill('2')
  await note.fill('A second suggestion on paper.')
  const original = (await family.read()).rounds[0]
  let writes = 0
  let resume!: () => void
  const hold = new Promise<void>((done) => {
    resume = done
  })
  await page.route('**/api/parent/observe', async (route) => {
    writes++
    await hold
    await route.continue()
  })
  await page.route('**/api/parent/family?*', (route) => route.abort('failed'), { times: 1 })
  try {
    await save.click()
    await expect.poll(() => writes).toBe(1)
    await expect(note).toBeDisabled()
    await expect(ideas).toBeDisabled()
    await expect(save).toBeDisabled()
    await expect(page.getByText('Updating round history…')).toBeVisible()
  } finally {
    resume()
  }
  await expect(page.getByRole('alert')).toContainText('Saved. History could not be refreshed.')
  await expect(note).toBeDisabled()
  await button(page, 'Refresh history').click()
  await expect(page.getByText('Observations saved.', { exact: true })).toBeFocused()
  await expect(note).toBeEnabled()
  expect(writes).toBe(1)
  const saved = (await family.read()).rounds[0]
  expect(saved.revision).toBe(original.revision + 1)
  expect(saved.parent_observation).toBe('A second suggestion on paper.')
  expect(saved.assistance.adult_content_ideas_given).toBe(2)
  expect(saved.raw_ideas).toEqual(original.raw_ideas)
})
