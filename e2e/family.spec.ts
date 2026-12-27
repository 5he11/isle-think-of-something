import { expect, test, type Page } from '@playwright/test'
import type { Family } from '../src/domain/types'
import { testPin as pin } from './fixture'
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
const click = (p: Page, name: string | RegExp) => button(p, name).click()
async function unlock(p: Page) {
  await p.getByLabel('Parent PIN').fill(pin)
  await click(p, 'Unlock')
}
async function begin(p: Page, probe = false) {
  await click(p, 'Start a visit')
  if (probe) await click(p, 'New Adventure')
  await click(p, /^Idea Basket/)
  await click(p, /^Story /)
  await click(p, 'Draw a topic')
  await click(p, 'Lots')
}
async function saved(p: Page) {
  await expect(p.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
}
async function fit(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}
test('Private setup, first flag, lost connection, tablet handover and third visit, notes and transfer', async ({
  page: p,
  browser,
  request,
  baseURL,
}) => {
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) throw new Error('Local server required')
  const errors: string[] = [],
    other: string[] = [],
    writes: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (new URL(r.url()).origin !== baseURL) other.push(new URL(r.url()).origin)
    if (r.url().endsWith('/api/checkpoint')) writes.push(r.method())
  })
  const post = async (path: string, data: unknown, token = '') =>
    request.post('/api/parent/' + path, { headers: { origin: baseURL!, 'X-Parent': token }, data })
  const login = async () => String((await (await post('login', { pin })).json()).token)
  // Each engine runs against the same isolated, newly migrated test server.
  const game = await (await request.get('/api/game')).json()
  if (game)
    expect(
      (await post('delete-all', { confirm: true, restore_id: game.restore_id }, await login())).ok(),
    ).toBeTruthy()
  const bad = await request.get('/api/unknown')
  expect(bad.status()).toBe(404)
  expect((await bad.json()).error).toBeTruthy()
  expect((await request.get('/api/parent/family')).status()).toBe(403)
  const shell = await p.goto('/harbour')
  expect(shell?.headers()['content-security-policy']).toContain("connect-src 'self'")
  await expect(p.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest')
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({
    name: 'Isle Think of Something!',
    display: 'standalone',
    start_url: '/',
  })
  expect(manifest.icons).toEqual([
    { src: '/ink-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/ink-512.png', sizes: '512x512', type: 'image/png' },
  ])
  for (const icon of manifest.icons) {
    const data = await request.get(icon.src)
    expect(data.headers()['content-type']).toContain('image/png')
    const png = await data.body()
    expect(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20)).toEqual(icon.sizes)
  }
  await p.reload()
  await click(p, 'Parent setup')
  await unlock(p)
  await click(p, 'I agree to private cloud saves')
  await click(p, 'Review prompts')
  const approval = p.getByLabel(/reviewed and approve/)
  await expect(approval).not.toBeChecked()
  const sheet = p.getByRole('region', { name: /^Sheet / })
  await expect(sheet).toHaveAccessibleName('Sheet 1 of 30 · Story · Training')
  await expect(sheet.locator('summary')).toHaveCount(10)
  await expect(button(p, 'Previous sheet')).toBeDisabled()
  await click(p, 'Next sheet')
  await expect(sheet).toHaveAccessibleName('Sheet 2 of 30 · Story · Training')
  await p.getByLabel('Review sheet').selectOption({ index: 29 })
  await expect(sheet).toHaveAccessibleName(/Sheet 30 of 30 · Description and information · Reserved/)
  await expect(button(p, 'Next sheet')).toBeDisabled()
  await expect(sheet.locator('summary')).toHaveCount(10)
  await sheet.locator('summary').first().click()
  await expect(sheet.locator('dl').first()).toContainText('transfer_probe')
  await expect(approval).not.toBeChecked()
  await approval.check()
  await click(p, 'Save bank review')
  await expect(p.getByText('Saved.', { exact: true })).toBeVisible()
  await click(p, 'Lock and exit')
  await begin(p)
  await saved(p)
  const n = writes.length
  await p.getByLabel('Idea', { exact: true }).fill('  bird copy microwave noise  ')
  expect(writes).toHaveLength(n)
  await click(p, 'Add idea')
  await expect(button(p, 'Surprise me')).toHaveCount(0)
  await fit(p)
  await click(p, "I'm done for now")
  await click(p, 'Surprise me')
  await click(p, 'Finish without stretching')
  await expect(p.getByText('The island has a new flag.')).toBeVisible()
  await expect(p.getByText('A new badge is in your Explorer Book.')).toBeVisible()
  await click(p, 'Leaf')
  // T22: the same first landing opens one garden alongside the flag.
  await click(p, 'Explore')
  const explore = p.getByRole('region', { name: 'Explore', exact: true })
  const garden = explore.getByText('Idea Garden', { exact: true })
  await expect(garden).toHaveCount(1)
  await garden.click()
  await expect(explore.getByText('A little seed is growing in the garden.', { exact: true })).toBeVisible()
  await click(p, 'Explorer Book')
  await expect(p.getByText('First Landing')).toBeVisible()
  await begin(p)
  await saved(p)
  await p.route('**/api/checkpoint', (r) => r.abort())
  await click(p, 'Need a clue')
  await click(p, 'Stop')
  await expect(p.getByText('Stopped.')).toBeVisible()
  await expect(p.getByText('Not saved yet.')).toBeVisible()
  await expect(p.locator('main')).not.toContainText(/keep playing|another round|unlock|safe\.|saved\./)
  await p.unroute('**/api/checkpoint')
  await click(p, 'Retry save')
  await saved(p)
  await click(p, 'Back to the island')
  await begin(p)
  await saved(p)
  const laptop = await browser.newPage({ baseURL, viewport: { width: 1260, height: 800 } })
  await laptop.goto('/')
  await click(laptop, 'Return to my ideas')
  await laptop.getByLabel('Who is typing?').selectOption('scribe')
  await laptop.getByLabel('Idea', { exact: true }).fill('bird sings at the window')
  await click(laptop, 'Confirm exact words')
  await click(laptop, "I'm done for now")
  await click(laptop, 'Keep them all')
  await click(laptop, 'Finish without stretching')
  await expect(button(laptop, 'Stone circles')).toBeVisible()
  await click(laptop, 'Choose later')
  await click(laptop, 'Parent Mode')
  await unlock(laptop)
  await laptop.locator('.history button').first().click()
  await laptop.getByLabel('Parent observation', { exact: true }).fill('Synthetic note')
  await laptop.getByText('Writing on paper', { exact: true }).click()
  await laptop.getByLabel('Writing attempted').selectOption('true')
  const note = laptop.waitForResponse((r) => r.url().endsWith('/parent/observe'))
  await click(laptop, 'Save observations')
  expect((await note).ok()).toBeTruthy()
  await click(laptop, 'Settings')
  await laptop.getByLabel(/Offer New Adventure/).check()
  await click(laptop, 'Save all settings')
  await expect(laptop.getByText('Saved.', { exact: true })).toBeVisible()
  await click(laptop, 'Lock and exit')
  await begin(laptop, true)
  await click(laptop, 'Skip')
  await saved(laptop)
  await click(laptop, 'Back to the harbour')
  await begin(laptop)
  await click(laptop, "I'm done for now")
  await click(laptop, 'Finish without choosing')
  await saved(laptop)
  await laptop.close()
  // This tablet has an older view of the same round. Its copy must remain
  // private and available for comparison even when the laptop has finished.
  await p.getByLabel('Idea', { exact: true }).fill('a different ending')
  await click(p, 'Add idea')
  await click(p, 'Stop')
  await expect(p.getByText('Not saved yet.')).toBeVisible()
  const res = await request.get('/api/parent/family', { headers: { 'X-Parent': await login() } })
  expect(res.headers()['cache-control']).toContain('no-store')
  const f = (await res.json()) as Family
  expect(f.rounds).toHaveLength(5)
  const firstSession = f.rounds[4].reward_context.session!
  expect(firstSession.new_round_from_harbour).toBe(false)
  expect(f.rounds[3].reward_context.session).toMatchObject({
    id: firstSession.id,
    opened_island: true,
    new_round_from_harbour: true,
    followed_reveal: true,
  })
  expect(f.rounds[2].reward_context.session?.id).not.toBe(firstSession.id)
  expect(f.rounds[2].reward_context.decoration_exit).toBe('later')
  expect(f.rounds[2].parent_observation).toBe('Synthetic note')
  expect(f.rounds[2].raw_ideas[0].input_mode).toBe('parent_scribe_verbatim')
  expect(f.rounds[2].optional_offline_writing.attempted).toBe(true)
  expect(f.rounds[4].raw_ideas[0].text).toBe('  bird copy microwave noise  ')
  expect(f.rounds[1].transfer_metrics?.novel_prompt).toBe(true)
  expect(f.adventure.unique_eligible_visit_count).toBe(4)
  expect(f.adventure.badge_ids).toEqual(
    expect.arrayContaining(['SAFE_STOP', 'CLUE_EXPLORER', 'NEW_ADVENTURE_VISITOR']),
  )
  await click(p, 'Back to the island')
  await click(p, 'Parent Mode')
  await unlock(p)
  const pending = p.getByRole('region', { name: 'Pending changes' })
  await pending.locator('summary').first().click()
  await expect(pending.locator('.copy-comparison')).toContainText('a different ending')
  await expect(pending.locator('.copy-comparison')).toContainText('bird sings at the window')
  await pending.getByText('All saved fields').click()
  await expect(pending.getByText(/Synthetic note/).first()).toBeVisible()
  await click(p, 'Review local copy')
  await expect(pending.locator('.preview pre')).toContainText('a different ending')
  await expect(pending.locator('.preview pre')).not.toContainText('Synthetic note')
  const discard = button(p, /^Discard local changes/)
  await expect(discard).toBeDisabled()
  await pending.getByLabel(/all unsaved changes/).check()
  await discard.click()
  await expect(button(p, 'Parent Mode')).toBeVisible()
  await expect(p.getByText('a different ending')).toHaveCount(0)
  const storage = await p.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    caches: 'caches' in window ? await caches.keys() : [],
    workers: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
    databases: typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0,
  }))
  expect(storage).toEqual({ local: 0, session: 0, caches: [], workers: 0, databases: 0 })
  expect(other).toEqual([])
  expect(errors).toEqual([])
})

test('C04 C05 T41–45: portable backup, cancellation, delete-all, file restore twice', async ({
  page,
  request,
  baseURL,
}) => {
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) throw new Error('Local server required')
  const signIn = async () => {
    const res = await request.post('/api/parent/login', { headers: { origin: baseURL }, data: { pin } })
    return (await res.json()).token as string
  }
  const previous = await (await request.get('/api/game')).json()
  if (previous) {
    const res = await request.post('/api/parent/delete-all', {
      headers: { origin: baseURL, 'X-Parent': await signIn() },
      data: { confirm: true, restore_id: previous.restore_id },
    })
    expect(res.ok()).toBe(true)
  }
  await page.goto('/')
  await click(page, 'Parent setup')
  await unlock(page)
  await click(page, 'I agree to private cloud saves')
  await click(page, 'Review prompts')
  await page.getByLabel(/reviewed and approve/).check()
  await click(page, 'Save bank review')
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
  await click(page, 'Lock and exit')
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.name).toBe('Isle Think of Something!')
  for (const icon of manifest.icons)
    expect((await request.get(icon.src)).headers()['content-type']).toContain('image/png')
  await begin(page)
  await page.getByLabel('Idea', { exact: true }).fill('bird@example.invalid')
  await click(page, 'Add idea')
  await click(page, 'Stop')
  await saved(page)
  await click(page, 'Back to the island')
  await click(page, 'Parent Mode')
  await unlock(page)
  await page.locator('.history button').first().click()
  await page.getByText('Delete this round', { exact: true }).click()
  await page.getByLabel(/Remove this round with/).check()
  await click(page, 'Cancel')
  await expect(page.locator('.history button')).toHaveCount(1)
  await click(page, 'Family data')
  await click(page, 'Prepare backup')
  await expect(button(page, 'Download')).toBeDisabled()
  await page.getByLabel(/reviewed the warning/).check()
  const downloaded = page.waitForEvent('download')
  await click(page, 'Download')
  const file = await (await downloaded).path()
  const { readFileSync } = await import('node:fs')
  const copy = JSON.parse(readFileSync(file, 'utf8')) as Family
  expect(copy.rounds[0].raw_ideas[0].text).toBe('bird@example.invalid')
  await page.getByLabel(/removes the entire family/).check()
  await click(page, 'Confirm permanent deletion')
  await click(page, 'Parent setup')
  await unlock(page)
  await click(page, 'I agree to private cloud saves')
  await click(page, 'Family data')
  await page.getByLabel('Backup file', { exact: true }).setInputFiles(file)
  for (let i = 0; i < 2; i++) {
    await click(page, 'Validate and review')
    await page.getByLabel(/Replace this profile/).check()
    const restored = page.waitForResponse((r) => r.url().includes('/parent/family?'))
    await click(page, 'Confirm restore')
    expect((await restored).ok()).toBe(true)
    await expect(button(page, 'Confirm restore')).toHaveCount(0)
  }
  const backup = await request.get('/api/parent/backup', { headers: { 'X-Parent': await signIn() } })
  expect(await backup.json()).toEqual(copy)
})
