import { expect, test, type Page } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const click = (page: Page, name: string | RegExp) => button(page, name).click()
const field = (page: Page) => page.getByLabel('Parent PIN', { exact: true })
async function enter(page: Page) {
  await field(page).fill(testPin)
  await click(page, 'Unlock')
}

test('C01 C04 family redirects and refused parent sessions relock private views without losing a pending visit', async ({
  page,
  browserName,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, { pseudonym: 'Example pilot' })
  const words = 'blue paper boat'
  const requests: string[] = []
  const outside: string[] = []
  const cached: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).origin !== baseURL) outside.push(r.resourceType())
    if (r.method() === 'POST') requests.push(new URL(r.url()).pathname)
  })
  page.on('response', (r) => {
    if (
      r.url().startsWith(baseURL + '/api/') &&
      r.ok() &&
      !r.headers()['cache-control']?.includes('no-store')
    )
      cached.push(new URL(r.url()).pathname)
  })
  await page.goto('/')
  await click(page, 'Start a visit')
  await click(page, /^Idea Basket/)
  await click(page, /^Story /)
  await click(page, 'Draw a topic')
  await click(page, 'Some')
  const saved = page.getByText('Your ideas are saved.', { exact: true })
  await expect(saved).toBeVisible()
  const count = requests.length
  await page.getByLabel('Idea', { exact: true }).pressSequentially(words)
  expect(requests).toHaveLength(count)
  await page.route('**/api/checkpoint', (route) =>
    route.fulfill({ status: 503, json: { error: 'Please retry.' } }),
  )
  await click(page, 'Add idea')
  await click(page, 'Stop')
  await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
  await click(page, 'Back to the island')
  await click(page, 'Parent Mode')
  const pseudonym = page.getByLabel('Export pseudonym')
  const renewLink = page.getByRole('link', { name: 'Open family sign-in separately' })
  const accessPage = {
    status: 403,
    contentType: 'text/html',
    headers: { 'cache-control': 'private, no-store' },
    body: '<p>Sign in again</p>',
  }
  await page.route('**/api/parent/login', (route) => route.fulfill(accessPage), { times: 1 })
  await enter(page)
  await expect(renewLink).toBeVisible()
  await expect(field(page)).toHaveAttribute('aria-invalid', 'false')
  await expect(field(page)).toHaveValue('')
  // WebKit cannot synthesise a redirect with route.fulfill. Use the HTML
  // sign-in page response there and exercise opaque redirects in the other engines.
  const challenge =
    browserName === 'webkit'
      ? { ...accessPage, status: 200 }
      : { status: 302, headers: { location: '/mock-sign-in' } }
  for (const response of [
    challenge,
    accessPage,
    { status: 403, json: { error: 'Session ended.' } },
    { status: 401, json: { error: 'Renew sign-in.' } },
  ]) {
    await enter(page)
    await click(page, 'Settings')
    await expect(pseudonym).toHaveValue('Example pilot')
    await pseudonym.fill('Private draft')
    await page.route('**/api/parent/settings', (route) => route.fulfill(response), { times: 1 })
    await click(page, 'Save all settings')
    await expect(field(page)).toHaveValue('')
    await expect(pseudonym).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Pending changes' })).toHaveCount(0)
    await expect(button(page, 'Family data')).toHaveCount(0)
    await expect(renewLink).toHaveCount(response.status === 403 && 'json' in response ? 0 : 1)
    expect((await family.read()).settings.pseudonym).toBe('Example pilot')
  }
  await enter(page)
  await expect(page.getByRole('region', { name: 'Pending changes' })).toBeVisible()
  await click(page, 'Review local copy')
  await expect(page.locator('.preview pre')).toContainText(words)
  // Exercise the restoration fallback in every engine. The separate history
  // test also checks a real frozen document, without request interception.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(field(page)).toHaveValue('')
  await expect(page.locator('.preview')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(words)
  await enter(page)
  await expect(page.getByRole('region', { name: 'Pending changes' })).toBeVisible()
  await page.unroute('**/api/checkpoint')
  await click(page, 'Retry save')
  await expect(page.getByRole('region', { name: 'Pending changes' })).toHaveCount(0)
  const { rounds } = await family.read()
  expect(rounds).toHaveLength(1)
  expect(rounds[0].stage).toBe('STOPPED')
  expect(rounds[0].raw_ideas.map((i) => i.text)).toEqual([words])
  await click(page, 'Lock and exit')
  await expect(button(page, 'Parent Mode')).toBeVisible()
  expect(outside).toEqual([])
  expect(cached).toEqual([])
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await caches.keys()).length,
      (await indexedDB.databases()).length,
    ]),
  ).toEqual([0, 0, 0, 0])
})

test('C04 a missing parent module after an update keeps pending changes recoverable', async ({
  page,
  request,
  baseURL,
}) => {
  const family = await freshFamily(request, baseURL, {})
  await page.goto('/')
  await click(page, 'Start a visit')
  await click(page, /^Idea Basket/)
  await click(page, /^Story /)
  await click(page, 'Draw a topic')
  await click(page, 'Some')
  await expect(page.getByText('Your ideas are saved.', { exact: true })).toBeVisible()
  const idea = 'a red kite'
  await page.route('**/api/checkpoint', (route) =>
    route.fulfill({ status: 503, json: { error: 'Please retry.' } }),
  )
  await page.getByLabel('Idea', { exact: true }).fill(idea)
  await click(page, 'Add idea')
  await click(page, 'Stop')
  await expect(page.getByText('Not saved yet.', { exact: true })).toBeVisible()
  await click(page, 'Back to the island')
  await page.route('**/assets/Parent-*.js', (route) =>
    route.fulfill({ status: 404, body: 'Previous release' }),
  )
  await click(page, 'Parent Mode')
  await enter(page)
  await expect(page.getByRole('heading', { name: 'Parent tools could not open' })).toBeVisible()
  await expect(button(page, 'Reload game')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Pending changes' })).toContainText(idea)
  await page.unroute('**/api/checkpoint')
  await click(page, 'Retry save')
  await page.unroute('**/assets/Parent-*.js')
  await click(page, 'Reload game')
  await click(page, 'Parent Mode')
  await enter(page)
  await expect(button(page, 'Settings')).toBeVisible()
  expect((await family.read()).rounds[0].raw_ideas.map((i) => i.text)).toEqual([idea])
})
