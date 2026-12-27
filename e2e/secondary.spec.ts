import { expect, test, type Page, type Request } from '@playwright/test'
import { freshFamily, testPin } from './fixture'
import type { Round } from '../src/domain/types'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const click = (page: Page, name: string | RegExp) => button(page, name).click()
const saved = (page: Page) => expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()

async function keyboard(page: Page, name: string | RegExp) {
  const target = button(page, name)
  await expect(target).toBeVisible()
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((e) => document.activeElement === e)) {
      await page.keyboard.press('Enter')
      return
    }
    await page.keyboard.press('Tab')
  }
  throw new Error('Cannot reach ' + name + ' using Tab')
}

async function start(page: Page, mode: RegExp, genre?: RegExp) {
  await click(page, 'Start a visit')
  await click(page, mode)
  if (genre) await click(page, genre)
  await click(page, 'Draw a topic')
  await click(page, 'Some')
}

test('T28 T29 T50 T51: optional paper writing and independent island settings', async ({
  page,
  baseURL,
  request,
}) => {
  const family = await freshFamily(request, baseURL, {
    reward_system_enabled: false,
    paper_enabled: true,
    animations_enabled: true,
    reduced_motion: true,
  })
  await page.goto('/')
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Explorer Book')).toHaveCount(0)

  // No island is needed for the observer route, optional stretch or quiet plan.
  await start(page, /^Story Portal/)
  await click(page, 'An observer')
  await click(page, 'Use this character')
  await click(page, 'Need a clue')
  await page.getByLabel('Idea', { exact: true }).fill('a green stripe')
  await click(page, 'Add idea')
  await click(page, "I'm done for now")
  await click(page, 'Keep them all')
  await page.getByLabel('What could happen next?').fill('two shadows')
  await click(page, 'Add and finish')
  await click(page, 'Yes, quiet time')
  await expect(page.getByRole('heading', { name: 'Quiet time' })).toBeVisible()
  await expect(page.getByText('a green stripe')).toBeVisible()
  await expect(page.getByText('two shadows')).toBeVisible()
  await expect(button(page, 'Stop')).toBeVisible()
  await click(page, 'Finish')
  await saved(page)
  await expect(page.getByText('Sea you later')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/flag|badge|unlock|reward|Explorer Visit/i)
  const disabled = await family.read()
  expect(disabled.rounds[0]).toMatchObject({
    paper_invited: true,
    stage: 'CHILD_COMPLETE',
    perspective_used: 'observer',
    stretch: 'two shadows',
    raw_idea_count: 1,
    assistance: { child_requested_hint_count: 1 },
    optional_offline_writing: { attempted: null },
    reward_context: { reward_system_enabled: false, reward_event_ids: [] },
  })
  expect(disabled.events).toHaveLength(0)

  // Hide the island with recording enabled, then pause recording as well.
  await family.change({ reward_system_enabled: true, island_visible: false, record_hidden: true })
  await page.reload()
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Explore')).toHaveCount(0)
  await start(page, /^Change Lab/)
  await click(page, 'Skip character')
  await click(page, 'Help')
  await click(page, 'Skip')
  await saved(page)
  expect((await family.read()).adventure.unique_eligible_visit_count).toBe(1)
  await family.change({ record_hidden: false })
  await page.reload()
  await start(page, /^Idea Basket/, /^Description/)
  await click(page, 'I need information first')
  await click(page, "I'm done for now")
  await click(page, 'Finish without choosing')
  await click(page, 'Yes, quiet time')
  await keyboard(page, 'Stop')
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await saved(page)
  const paused = await family.read()
  expect(paused.adventure.unique_eligible_visit_count).toBe(1)
  expect(paused.rounds[0].actions).toEqual(['information_needed', 'stop'])
  expect(paused.rounds[0].paper_invited).toBe(true)

  // An existing deferred flag survives disabling and re-enabling the island.
  await family.change({ island_visible: true, reward_system_enabled: false })
  await page.reload()
  await expect(button(page, 'Start a visit')).toBeVisible()
  await expect(button(page, 'Decorate')).toHaveCount(0)
  await family.change({ reward_system_enabled: true })
  await page.reload()
  await expect(page.locator('.sailor')).toHaveCSS('animation-name', 'none')
  await click(page, 'Decorate')
  await click(page, 'Flag symbol')
  await expect(button(page, 'Leaf')).toBeVisible()
  await keyboard(page, 'Stop')
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  expect((await family.read()).adventure.offered_pools).toEqual(['flag_symbols_v1'])
})

test('T60: keep the collection after the final chapter and enter the first Island Season', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { reduced_motion: true, animations_enabled: true })
  // Start with a real exposure to obtain a current, unmodified client snapshot.
  await page.goto('/')
  await click(page, 'Start a visit')
  await click(page, /^Idea Basket/)
  await click(page, /^Story /)
  const exposed = page.waitForRequest((r) => r.url().endsWith('/api/checkpoint'))
  await click(page, 'Draw a topic')
  await saved(page)
  const template = (await exposed).postDataJSON().round as Round
  expect(template.stage).toBe('FAMILIARITY_CHECK_OPTIONAL')
  async function skippedVisits(count: number, first = false) {
    for (let i = 0; i < count; i++) {
      const round = structuredClone(template)
      if (first && i === 0) round.revision = 1
      else {
        round.round_id = crypto.randomUUID()
        round.prompt_seen_before = true
      }
      round.stage = 'SKIPPED'
      round.skips.prompt_skipped = true
      round.actions = ['skip']
      await family.post('checkpoint', { round, request_id: crypto.randomUUID() })
    }
  }
  await skippedVisits(55, true)
  const completed = (await family.read()).adventure
  expect(completed.unique_eligible_visit_count).toBe(55)
  expect(completed.current_chapter).toBe('main_complete')
  expect(completed.unlocked_milestone_ids).toHaveLength(10)
  await page.reload()
  await click(page, 'Explore')
  await expect(page.getByText('Island Seasons', { exact: true })).toBeVisible()
  await click(page, 'Decorate')
  await click(page, 'Sculpture')
  await click(page, 'Dolphin')
  await expect(button(page, 'Start a visit')).toBeVisible()

  // Replay remains available and the child can still leave from the keyboard.
  await keyboard(page, 'Start a visit')
  await keyboard(page, /^Idea Basket/)
  await keyboard(page, /^Opinion/)
  await keyboard(page, 'Draw a topic')
  await keyboard(page, 'Stop')
  await saved(page)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  expect((await family.read()).adventure.unique_eligible_visit_count).toBe(56)
  await skippedVisits(10)
  const beforeSeason = (await family.read()).adventure
  expect(beforeSeason.unique_eligible_visit_count).toBe(66)
  expect(beforeSeason.offered_pools).not.toContain('spring_v1')
  await page.reload()
  await start(page, /^Idea Basket/, /^Opinion/)
  await click(page, 'Need a clue')
  await click(page, "I'm done for now")
  await click(page, 'Finish without choosing')
  await expect(page.getByText('Spring tree', { exact: true })).toBeVisible()
  await click(page, 'Butterfly')
  await expect(button(page, 'Start a visit')).toBeVisible()
  await page.reload()
  await click(page, 'Decorate')
  await expect(button(page, /Sculpture.*Dolphin/)).toBeVisible()
  await expect(button(page, /Spring tree.*Butterfly/)).toBeVisible()
  const season = (await family.read()).adventure
  expect(season.unique_eligible_visit_count).toBe(67)
  expect(season.current_chapter).toBe('island_seasons')
  expect(season.unlocked_milestone_ids).toEqual([...completed.unlocked_milestone_ids, 'season_1'])
  expect(season.cosmetic_equipped).toMatchObject({ sculpture: 'dolphin', tree_decoration: 'butterfly' })
})

test('C01 C03 C05 recover from an expired sign-in, a quota response and an offline Stop in the original tab', async ({
  page,
  context,
  request,
  baseURL,
  browserName,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await page.goto('/')
  await start(page, /^Idea Basket/, /^Story /)
  await saved(page)
  const idea = page.getByLabel('Idea', { exact: true })
  const words = '  cloud shaped like a mitten  '
  await idea.fill(words)
  await page.route('**/api/checkpoint', (r) =>
    r.fulfill({ status: 401, json: { error: 'Please renew family sign-in.' } }),
  )
  await click(page, 'Add idea')
  await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
  await page.getByText('Save help for a grown-up').click()
  const freshPage = context.waitForEvent('page')
  await page.getByRole('link', { name: 'Renew family sign-in separately' }).click()
  const other = await freshPage
  await click(other, 'Parent Mode')
  await expect(other.getByLabel('Parent PIN')).toBeVisible()
  await other.close()
  await page.unroute('**/api/checkpoint')
  await page.route('**/api/checkpoint', (r) =>
    r.fulfill({
      status: 503,
      json: { error: 'Storage limit reached. Keep this tab open and retry when capacity returns.' },
    }),
  )
  await click(page, 'Retry save')
  await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
  const summary = page.getByText('Save help for a grown-up')
  if (!(await page.getByText(/Storage limit reached/).isVisible())) await summary.click()
  await expect(page.getByText(/Storage limit reached/)).toBeVisible()
  await page.unroute('**/api/checkpoint')
  await context.setOffline(true)
  try {
    await click(page, 'Need a clue')
    await click(page, 'Stop')
    await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
    await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/badge|flag|Your ideas are saved/)
    const warning = page.getByRole('alert')
    await expect(warning).toContainText('Keep this tab open.')
    await warning.getByText('Save help for a grown-up').click()
    await expect(warning.getByText(/Reloading or closing can lose unsaved changes/)).toBeVisible()
    if (browserName === 'chromium') {
      // The click above gives the page user activation for a native close warning.
      const [dialog] = await Promise.all([
        page.waitForEvent('dialog', { timeout: 7500 }),
        page.close({ runBeforeUnload: true }),
      ])
      await dialog.dismiss()
      expect(dialog.type()).toBe('beforeunload')
      await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
      await expect(warning).toBeVisible()
    }
    expect((await family.read()).rounds[0].raw_ideas).toEqual([])
  } finally {
    await context.setOffline(false)
  }
  await saved(page)
  await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  if (browserName === 'chromium') {
    // Playwright may automatically accept a beforeunload dialog without a listener.
    const dialogs: string[] = []
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.type())
      await dialog.accept()
    })
    await Promise.all([
      page.waitForEvent('close', { timeout: 7500 }),
      page.close({ runBeforeUnload: true }),
    ])
    expect(dialogs).toEqual([])
  }
  const f = await family.read()
  expect(f.rounds).toHaveLength(1)
  expect(f.rounds[0].raw_ideas.map((i) => i.text)).toEqual([words])
  expect(f.rounds[0].actions).toEqual(['idea_added', 'clue_requested', 'stop'])
  expect(f.events.filter((e) => e.event_type === 'explorer_visit')).toHaveLength(1)
  expect(f.adventure.unique_eligible_visit_count).toBe(1)
})

for (const exit of ['Stop', 'Skip'] as const) {
  test(`C03 T06 offline ${exit} closes a resumed round before the next visit`, async ({
    page,
    request,
    baseURL,
  }) => {
    const family = await freshFamily(request, baseURL, {})
    await page.goto('/')
    await start(page, /^Idea Basket/, /^Story /)
    await saved(page)
    const [original] = (await family.read()).rounds
    await page.reload()
    await click(page, 'Return to my ideas')
    await expect(page.getByLabel('Idea', { exact: true })).toBeVisible()

    await page.route('**/api/checkpoint', (route) =>
      route.fulfill({ status: 503, json: { error: 'Please retry.' } }),
    )
    await click(page, exit)
    await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
    await click(page, exit === 'Stop' ? 'Back to the island' : 'Back to the harbour')
    await expect(button(page, 'Start a visit')).toBeVisible()
    await expect(button(page, 'Return to my ideas')).toHaveCount(0)
    expect((await family.read()).rounds[0].stage).toBe('GENERATION')

    if (exit === 'Stop') {
      // Lock and exit fetches a fresh copy which still predates this Stop.
      await click(page, 'Parent Mode')
      await page.getByLabel('Parent PIN').fill(testPin)
      await click(page, 'Unlock')
      await expect(page.getByRole('heading', { name: 'Unsaved changes on this device' })).toBeVisible()
      await click(page, 'Lock and exit')
      await expect(button(page, 'Start a visit')).toBeVisible()
      await expect(button(page, 'Return to my ideas')).toHaveCount(0)
    }

    // The next visit must flush the queued exit without a reload or manual retry.
    await page.unroute('**/api/checkpoint')
    await start(page, /^Idea Basket/, /^Opinion/)
    await page.getByLabel('Idea', { exact: true }).fill('a striped tent')
    await click(page, 'Add idea')
    await saved(page)
    const { rounds, events } = await family.read()
    expect(rounds).toHaveLength(2)
    expect(rounds.find((r) => r.round_id === original.round_id)).toMatchObject({
      stage: exit === 'Stop' ? 'STOPPED' : 'SKIPPED',
      revision: original.revision + 1,
      actions: [exit.toLowerCase()],
    })
    expect(
      events.filter((e) => e.round_id === original.round_id && e.event_type === 'explorer_visit'),
    ).toHaveLength(1)
    expect(rounds.find((r) => r.round_id !== original.round_id)?.raw_ideas.map((i) => i.text)).toEqual([
      'a striped tent',
    ])
  })
}

// Use invented text only. A null response leaves the session listening until cancelled.
async function simulateSpeech(page: Page, replies: (string | null | { error: 'not-allowed' })[]) {
  await page.addInitScript((replies) => {
    class LocalOnly {
      static async available(options: { langs: string[]; processLocally: boolean; quality?: string }) {
        const { langs, processLocally, quality } = options
        return processLocally && langs.length === 1 && langs[0] === 'en-GB' && quality === 'dictation'
          ? 'available'
          : 'unavailable'
      }
      private local = false
      lang = ''
      quality = 'command'
      get processLocally() {
        return this.local
      }
      set processLocally(value: boolean) {
        this.local = value
      }
      onresult?: (event: unknown) => void
      onerror?: (event: unknown) => void
      start() {
        if (!this.local || this.lang !== 'en-GB' || this.quality !== 'dictation')
          throw new Error('On-device English dictation required')
        const reply = replies.shift()
        if (reply == null) return
        if (typeof reply !== 'string') return this.onerror?.(reply)
        this.onresult?.({ results: [{ isFinal: true, 0: { transcript: reply } }] })
      }
      abort() {}
    }
    for (const key of ['SpeechRecognition', 'webkitSpeechRecognition'])
      Object.defineProperty(window, key, { value: LocalOnly, configurable: true })
  }, replies)
}

test('C04 optional on-device speech stores only reviewed text and makes no audio request', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await simulateSpeech(page, [null, 'lighthouse pear'])
  const uploads: string[] = [],
    outside: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).origin !== baseURL) outside.push(req.resourceType())
    if (req.method() === 'POST') uploads.push(req.headers()['content-type'])
  })
  await page.goto('/')
  await start(page, /^Idea Basket/, /^Story /)
  await saved(page)
  const before = uploads.length
  const speak = page.getByRole('button', { name: 'Speak on this device' })
  await speak.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Cancel listening' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(speak).toBeFocused()
  await page.keyboard.press('Enter')
  const idea = page.getByLabel('Idea', { exact: true })
  await expect(idea).toHaveValue('lighthouse pear')
  await expect(idea).toBeFocused()
  await idea.fill('lighthouse pair')
  const correction = page.getByRole('checkbox', { name: 'A parent corrected these words' })
  await expect(correction).not.toBeChecked()
  await correction.check()
  expect(uploads).toHaveLength(before)
  await click(page, 'Confirm spoken words')
  await saved(page)
  // A second visit to the game receives the confirmed wording only. Parent
  // records still need the exact raw and corrected forms after the next save.
  const childData = page.waitForResponse('**/api/game')
  await page.reload()
  const resumed = await (await childData).json()
  expect(resumed.resume.raw_ideas).toMatchObject([{ provenance: 'child', text: 'lighthouse pair' }])
  expect(JSON.stringify(resumed)).not.toContain('lighthouse pear')
  await click(page, 'Return to my ideas')
  await click(page, "I'm done for now")
  await click(page, 'Surprise me')
  await click(page, 'Stop')
  await saved(page)
  const r = (await family.read()).rounds[0]
  expect(r.raw_ideas.map((i) => [i.provenance, i.text])).toEqual([
    ['speech_recognition_raw', 'lighthouse pear'],
    ['parent_transcription_correction', 'lighthouse pair'],
    ['child', 'lighthouse pair'],
  ])
  expect(r.selection.selected_idea_ids).toEqual([r.raw_ideas[2].idea_id])
  expect(r.raw_idea_count).toBe(1)
  expect(outside).toEqual([])
  expect([...new Set(uploads)]).toEqual(['application/json'])
})

test('C03 C04 offline speech keeps only confirmed words across Stop, retry and a private backup', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await simulateSpeech(page, ['blue waves', 'see horse', 'white sale', 'missed boat'])
  await page.goto('/')
  await start(page, /^Idea Basket/, /^Story /)
  await saved(page)
  const idea = page.getByLabel('Idea', { exact: true })
  const correction = page.getByRole('checkbox', { name: 'A parent corrected these words' })
  const speak = async (words: string) => {
    await click(page, 'Speak on this device')
    await expect(idea).toHaveValue(words)
  }
  const writes: string[] = []
  const unexpected: string[] = []
  function inspectCheckpoint(req: Request) {
    const url = new URL(req.url())
    if (
      url.origin === baseURL &&
      url.pathname === '/api/checkpoint' &&
      req.method() === 'POST' &&
      req.headers()['content-type'] === 'application/json'
    )
      writes.push(req.postData() ?? '')
    else if (url.origin !== baseURL || req.method() !== 'GET') unexpected.push(req.resourceType())
  }
  page.on('request', inspectCheckpoint)
  await context.setOffline(true)
  try {
    await speak('blue waves')
    expect(writes).toHaveLength(0)
    await click(page, 'Confirm spoken words')
    await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
    await speak('see horse')
    await idea.fill('sea horse')
    await correction.check()
    await idea.fill('  sea  horse ')
    await expect(correction).not.toBeChecked()
    await click(page, 'Confirm spoken words')
    await speak('white sale')
    await idea.fill('white sail')
    await correction.check()
    await click(page, 'Confirm spoken words')
    await idea.fill('a red buoy')
    await click(page, 'Add another idea')
    await speak('missed boat')
    await idea.fill('mist boat')
    await correction.check()
    await click(page, 'Stop')
    await expect(page.getByRole('heading', { name: 'Stopped.' })).toBeVisible()
    expect((await family.read()).rounds[0].raw_ideas).toEqual([])
  } finally {
    await context.setOffline(false)
  }
  await saved(page)
  page.off('request', inspectCheckpoint)
  expect(unexpected).toEqual([])
  expect(writes.join('')).toContain('white sail')
  expect(writes.join('')).not.toMatch(/missed boat|mist boat/)
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await caches.keys()).length,
      (await indexedDB.databases()).length,
    ]),
  ).toEqual([0, 0, 0, 0])
  const round = (await family.read()).rounds[0]
  expect(round).toMatchObject({ stage: 'STOPPED', input_mode: 'mixed', raw_idea_count: 4 })
  expect(round.raw_ideas.map((i) => [i.provenance, i.text])).toEqual([
    ['speech_recognition_raw', 'blue waves'],
    ['child', 'blue waves'],
    ['speech_recognition_raw', 'see horse'],
    ['child', '  sea  horse '],
    ['speech_recognition_raw', 'white sale'],
    ['parent_transcription_correction', 'white sail'],
    ['child', 'white sail'],
    ['child', 'a red buoy'],
  ])
  await click(page, 'Back to the island')
  await click(page, 'Parent Mode')
  await page.getByLabel('Parent PIN').fill(testPin)
  await click(page, 'Unlock')
  await click(page, 'Family data')
  await click(page, 'Prepare backup')
  const preview = await page.locator('.preview pre').innerText()
  expect(preview).not.toMatch(/missed boat|mist boat|data:audio/i)
  expect(JSON.parse(preview).rounds).toEqual([round])
})

test('C04 speech permission denial leaves typing and Parent scribe available', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await simulateSpeech(page, [{ error: 'not-allowed' }])
  await page.goto('/')
  await start(page, /^Idea Basket/, /^Story /)
  await click(page, 'Speak on this device')
  await expect(page.getByText('Try typing or ask a parent to write for you.')).toBeVisible()
  const idea = page.getByLabel('Idea', { exact: true })
  await expect(idea).toBeFocused()
  await idea.fill('a copper fish')
  await click(page, 'Add idea')
  await page.getByLabel('Who is typing?').selectOption('scribe')
  await idea.fill('a paper canoe')
  await click(page, 'Confirm exact words')
  await click(page, 'Stop')
  await saved(page)
  expect((await family.read()).rounds[0].raw_ideas.map((i) => [i.text, i.input_mode])).toEqual([
    ['a copper fish', 'child_typing'],
    ['a paper canoe', 'parent_scribe_verbatim'],
  ])
})

test('T50 Keyboard-only play can reach the harbour after a first visit and defer the flag', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await page.goto('/')
  for (const name of ['Start a visit', /^Idea Basket/, /^Story /, 'Draw a topic', 'Some'])
    await keyboard(page, name)
  const text = page.getByLabel('Idea', { exact: true })
  await expect(text).toBeVisible()
  for (let i = 0; i < 24; i++) {
    if (await text.evaluate((el) => document.activeElement === el)) break
    await page.keyboard.press('Tab')
  }
  await expect(text).toBeFocused()
  await page.keyboard.type('small striped sailing boat')
  for (const name of [
    'Add idea',
    "I'm done for now",
    'Keep them all',
    'Finish without stretching',
    'Choose later',
  ])
    await keyboard(page, name)
  await expect(button(page, 'Start a visit')).toBeVisible()
  const f = await family.read()
  expect(f.rounds[0].raw_ideas[0].text).toBe('small striped sailing boat')
  expect(f.adventure.unique_eligible_visit_count).toBe(1)
  expect(f.adventure.deferred_cosmetic_choices).toContain('flag_symbols_v1')
})
