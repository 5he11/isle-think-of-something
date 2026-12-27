import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Family, Round } from '../src/domain/types'
import { testPin as pin } from './fixture'

const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
const click = (p: Page, name: string | RegExp) => button(p, name).click()
const caution = 'Adventure progression records participation and exploration, not writing skill or mastery.'
const ideas = ['  bird "chirps", café  ', 'bird sings']
const note = '=2+2, "quotation"\n000 000 0000'
const cancel = (p: Page) => p.locator('.preview').getByRole('button', { name: 'Cancel' }).click()

async function download(p: Page, label: string, filename: string) {
  await click(p, label)
  await expect(button(p, 'Download')).toBeDisabled()
  await p.getByLabel(/reviewed the warning/).check()
  const pending = p.waitForEvent('download')
  await click(p, 'Download')
  const file = await pending
  expect(file.suggestedFilename()).toBe(filename)
  const path = await file.path()
  const text = readFileSync(path, 'utf8')
  expect(text).toContain(caution)
  await expect(p.getByText('Download requested.', { exact: true })).toBeVisible()
  await cancel(p)
  return { path, text }
}

test('C05 T41–49: round downloads and repeated restore of a decorated island', async ({
  page: p,
  request,
  baseURL,
}) => {
  if (baseURL !== 'http://127.0.0.1:4216') throw new Error('Local test server required')
  const signIn = async () => {
    const res = await request.post('/api/parent/login', { headers: { origin: baseURL }, data: { pin } })
    expect(res.ok()).toBe(true)
    return (await res.json()).token as string
  }
  if (await (await request.get('/api/game')).json()) {
    const res = await request.post('/api/parent/delete-all', {
      headers: { origin: baseURL, 'X-Parent': await signIn() },
      data: { confirm: true },
    })
    expect(res.ok()).toBe(true)
  }
  await p.goto('/')
  await click(p, 'Parent setup')
  await p.getByLabel('Parent PIN').fill(pin)
  await click(p, 'Unlock')
  await click(p, 'I agree to private cloud saves')
  await click(p, 'Review prompts')
  await p.getByLabel(/reviewed and approve/).check()
  await click(p, 'Save bank review')
  await expect(p.getByText('Saved.', { exact: true })).toBeVisible()
  await click(p, 'Lock and exit')
  await click(p, 'Start a visit')
  await click(p, /^Idea Basket/)
  await click(p, /^Story /)
  await click(p, 'Draw a topic')
  await click(p, 'Lots')
  // Wait for the stage's focus change before entering the exact test wording.
  await expect(p.getByRole('heading', { level: 1, name: 'Idea Basket' })).toBeFocused()
  const input = p.getByLabel('Idea', { exact: true })
  for (const [index, words] of ideas.entries()) {
    await input.click()
    await expect(input).toBeFocused()
    await p.keyboard.insertText(words)
    await expect(input).toHaveValue(words)
    await click(p, index ? 'Add another idea' : 'Add idea')
    await expect(input).toHaveValue('')
  }
  await click(p, "I'm done for now")
  await click(p, 'Keep them all')
  await click(p, 'Finish without stretching')
  await expect(p.getByText('The island has a new flag.')).toBeVisible()
  await click(p, 'Leaf')
  await expect(button(p, 'Parent Mode')).toBeVisible()
  await expect(button(p, 'Copy for ChatGPT')).toHaveCount(0)
  expect((await request.get('/api/parent/backup')).status()).toBe(403)
  await click(p, 'Parent Mode')
  await p.getByLabel('Parent PIN').fill(pin)
  await click(p, 'Unlock')
  await p.locator('.history button').first().click()
  await p.getByLabel('Parent observation', { exact: true }).fill(note)
  await p.getByText('Review similar ideas', { exact: true }).click()
  for (const idea of ideas) await p.getByRole('checkbox', { name: idea.trim() }).check()
  await click(p, 'Group selected ideas')
  await click(p, 'Save observations')
  await expect(p.getByText('Observations saved.')).toBeVisible()

  await click(p, 'Copy for ChatGPT')
  await expect(button(p, 'Copy to clipboard')).toBeDisabled()
  await expect(p.locator('.preview pre')).toContainText(caution)
  await cancel(p)

  // Exercise a denied write and a retry without touching the computer's clipboard.
  await p.evaluate(() => {
    let blocked = true
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(value: string) {
          if (blocked) {
            blocked = false
            throw new DOMException('Blocked', 'NotAllowedError')
          }
          document.body.dataset.copied = value
        },
      },
    })
  })
  await click(p, 'Copy for ChatGPT')
  const preview = await p.locator('.preview pre').textContent()
  await p.getByLabel(/reviewed the warning/).check()
  await click(p, 'Copy to clipboard')
  await expect(p.getByText(/Clipboard access failed/)).toBeVisible()
  await click(p, 'Copy to clipboard')
  await expect(p.getByText('Copied to the clipboard.')).toBeVisible()
  expect(await p.evaluate(() => document.body.dataset.copied)).toBe(preview)
  await cancel(p)

  const csv = (await download(p, 'CSV', 'isle-records.csv')).text
  const json = JSON.parse((await download(p, 'JSON', 'isle-records.json')).text)
  const md = (await download(p, 'Markdown', 'isle-records.md')).text
  expect(json.pseudonym).toBe('H')
  expect(json.interpretation_caution).toContain('This is one observational round.')
  const r: Round = json.periods[0].rounds[0]
  expect(r.parent_observation).toBe(note)
  expect(r.raw_ideas.map((i) => i.text)).toEqual(ideas)
  expect(r.parent_semantic_duplicate_groups).toEqual([r.raw_ideas.map((i) => i.idea_id)])
  expect(r.distinct_idea_count).toBe(1)
  expect(csv).toContain('"\'=2+2, ""quotation""\n000 000 0000"')
  for (const data of [r.reward_context, r.raw_ideas])
    expect(csv).toContain(JSON.stringify(data).replaceAll('"', '""'))
  expect(md).toContain(ideas[0])
  expect(md).toContain(JSON.stringify(r.reward_context, null, 2))

  await click(p, 'Family data')
  const { path, text } = await download(p, 'Prepare backup', 'isle-backup.json')
  const copy = JSON.parse(text) as Family
  expect(copy.rounds).toHaveLength(1)
  expect(copy.rounds[0].round_id).toBe(r.round_id)
  expect(copy.rounds[0].reward_context).toEqual(r.reward_context)
  expect(copy.rounds[0].export_history[0]).toMatchObject({
    status: 'copied_by_parent',
    submitted_by_parent: false,
  })
  expect(copy.rounds[0].export_history.map((e) => e.method)).toEqual([
    'clipboard',
    'csv_file',
    'json_file',
    'markdown_file',
  ])
  expect(copy.rounds[0].chatgpt_submission.submitted_by_parent).toBe(false)
  expect(copy.adventure.unique_eligible_visit_count).toBe(1)
  expect(copy.adventure.cosmetic_equipped.harbour_flag).toBe('leaf')
  expect(copy.events.length).toBeGreaterThan(0)
  expect(new Set(copy.events.map((e) => e.reward_event_id)).size).toBe(copy.events.length)

  const headers = { 'X-Parent': await signIn() }
  const read = async () => await (await request.get('/api/parent/backup', { headers })).json()
  expect(await read()).toEqual(copy)
  expect((await request.get('/api/parent/snapshots', { headers })).status()).toBe(404)
  await click(p, 'Rounds')
  await p.locator('.history button').first().click()
  await p.getByText('Delete this round', { exact: true }).click()
  await p.getByLabel('Adventure memory').selectOption('keep')
  await p.getByLabel(/Remove this round with/).check()
  await click(p, 'Confirm deletion')
  await expect(p.locator('.history button')).toHaveCount(0)
  const deleted = await read()
  expect(deleted.rounds).toEqual([])
  expect(deleted.events).toEqual(copy.events)
  await click(p, 'Family data')
  const picker = p.getByLabel('Backup file', { exact: true })
  await picker.setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await click(p, 'Validate and review')
  await expect(p.getByRole('alert')).toBeVisible()
  await expect(button(p, 'Confirm restore')).toHaveCount(0)
  expect(await read()).toEqual(deleted)

  await p.getByLabel(/removes the entire family/).check()
  await click(p, 'Confirm permanent deletion')
  await click(p, 'Parent setup')
  expect(await (await request.get('/api/game')).json()).toBeNull()
  await p.getByLabel('Parent PIN').fill(pin)
  await click(p, 'Unlock')
  await click(p, 'I agree to private cloud saves')
  await click(p, 'Family data')
  headers['X-Parent'] = await signIn()

  // Version 1.0 preceded independent paper records and timing consent.
  const legacy = {
    ...copy,
    version: '1.0.0',
    paper: undefined,
    settings: { ...copy.settings, timing_enabled: undefined },
  }
  const fixture = {
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(legacy)),
  }
  for (const file of [fixture, path, path]) {
    await picker.setInputFiles(file)
    await click(p, 'Validate and review')
    await expect(button(p, 'Confirm restore')).toBeDisabled()
    await p.getByLabel(/Replace this profile/).check()
    const restored = p.waitForResponse((r) => r.url().includes('/parent/family?'))
    await click(p, 'Confirm restore')
    expect((await restored).ok()).toBe(true)
    await expect(button(p, 'Confirm restore')).toHaveCount(0)
    expect(await read()).toEqual(copy)
  }
})
