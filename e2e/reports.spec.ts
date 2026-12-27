import { expect, test } from '@playwright/test'
import { freshFamily, testPin } from './fixture'
import { newRound, type Game } from '../src/domain/types'

test('C06 compares separate assessed samples and keeps missing evidence out of printed rates', async ({
  page,
  request,
  baseURL,
  browserName,
}, info) => {
  const family = await freshFamily(request, baseURL, { reward_system_enabled: false })
  const game: Game = await (await request.get('/api/game')).json()
  const measured = game.prompts.filter((p) => p.training_or_probe === 'measured' && p.genre === 'story')
  // A matching but interrupted round in the baseline must not mask a change in support.
  for (const [index, support] of ([3, 0, 0] as const).entries()) {
    const round = newRound(
      { ...game, support: { 'story:idea_basket': support } },
      measured[index],
      'idea_basket',
    )
    round.stage = 'CHILD_COMPLETE'
    round.local_date = index === 2 ? '2001-02-01' : '2001-01-01'
    round.topic_familiarity = index === 2 ? 'unfamiliar' : 'familiar'
    round.actions = ['idea_added', 'round_complete']
    round.raw_ideas.push({
      idea_id: crypto.randomUUID(),
      text: 'Synthetic fragment ' + index,
      created_order: 1,
      provenance: 'child',
    })
    await family.post('checkpoint', { round, request_id: crypto.randomUUID() })
    const saved = (await family.read()).rounds.find((r) => r.round_id === round.round_id)!
    saved.observation.assessed = true
    saved.observation.interrupted = index === 1
    saved.assistance.adult_content_ideas_given = index === 0 ? null : 0
    await family.observe(saved)
  }

  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await click('Parent Mode')
  await page.getByLabel('Parent PIN').fill(testPin)
  await click('Unlock')
  await click('Reports')
  const warning = page.getByText(/No rounds match on starting support/)
  await expect(warning).toBeVisible()
  await expect(page.getByText('1 round assessed and complete · 1 excluded · 1 interrupted.')).toBeVisible()
  const rate = page.getByRole('listitem').filter({ hasText: 'No adult content suggestions' })
  await expect(rate.first()).toContainText('No sample · 1 missing')
  await expect(rate.last()).toContainText('1/1 (100%) · 0 missing')
  const preview = async (label: string) => {
    await click(label)
    const data = JSON.parse(await page.locator('.preview pre').innerText())
    await click('Cancel')
    return data
  }
  const json = await preview('JSON')
  const print = await preview('Review for printing')
  expect(print.interpretation_caution).toContain(await warning.innerText())
  for (const index of [0, 1]) {
    const group = print.periods[index]
    const file = json.periods[index]
    expect(group.learning).toEqual(file.summary.learning)
    expect(group.adventure).toEqual(file.summary.adventure)
    expect(group.raw_fragments).toBeUndefined()
    expect(group.learning.measured.rates['No adult content suggestions']).toMatchObject(
      index ? { n: 1, yes: 1, missing: 0, percent: 100 } : { n: 0, yes: 0, missing: 1, percent: null },
    )
  }
  await page.emulateMedia({ media: 'print' })
  await expect(warning).toBeVisible()
  await expect(page.locator('.history').first()).toBeHidden()
  await expect(rate.last().locator('.paper-bar')).toBeVisible()
  await expect(rate.first().locator('.paper-bar')).toHaveCount(0)
  if (browserName === 'chromium') {
    await page.pdf({ path: info.outputPath('comparison.pdf'), format: 'A4' })
  }
  await page.emulateMedia({ media: 'screen' })
  await page.getByLabel('Starting support').selectOption('3')
  await expect(warning).toHaveCount(0)
  await expect(page.getByText('No saved rounds in this selection.')).toBeVisible()
  const filtered = await preview('JSON')
  expect(filtered.periods[0].rounds).toHaveLength(1)
  expect(filtered.periods[1].rounds).toEqual([])
  expect(filtered.interpretation_caution).toContain('assessed rounds in both periods')
})
