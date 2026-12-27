import { expect, test, type APIRequestContext } from '@playwright/test'

import { testPin as pin } from './fixture'
const login = '/api/parent/login'

async function emptyIsland(request: APIRequestContext, baseURL?: string) {
  if (baseURL !== 'http://127.0.0.1:4216') throw new Error('Local Playwright server required')
  // Each browser starts at setup on the disposable D1 database.
  const previous = await (await request.get('/api/game')).json()
  if (previous) {
    const auth = await request.post(login, { headers: { origin: baseURL }, data: { pin } })
    expect(auth.ok()).toBe(true)
    const reset = await request.post('/api/parent/delete-all', {
      headers: { origin: baseURL, 'X-Parent': (await auth.json()).token },
      data: { confirm: true, restore_id: previous.restore_id },
    })
    expect(reset.ok()).toBe(true)
  }
}

test('C01 Parent PIN preserves exact mixed characters during setup and sign-in', async ({
  page,
  request,
  baseURL,
}) => {
  await emptyIsland(request, baseURL)

  const submitted: string[] = []
  page.on('request', (r) => {
    if (r.url() === baseURL + login) submitted.push(r.postDataJSON().pin)
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const field = page.getByLabel('Parent PIN', { exact: true })
  const alert = page.getByRole('alert')
  const submit = async (value: string, expected: string, status: number) => {
    await field.fill(value)
    const pending = page.waitForResponse(baseURL + login, { timeout: 7500 })
    await click('Unlock')
    const response = await pending
    expect(response.request().postDataJSON()).toEqual({ pin: expected })
    expect(response.status()).toBe(status)
    if (status === 403) await expect(alert).toContainText(/PIN/i)
  }

  await page.goto('/')
  for (const value of ['', '24681', '       ', 'a'.repeat(129)]) {
    await click('Parent setup')
    await expect(page.locator('form')).toHaveJSProperty('noValidate', true)
    await expect(field).not.toHaveAttribute('inputmode', 'numeric')
    await field.fill(value)
    await click('Unlock')
    await expect(alert).toContainText('6 to 128 characters')
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await click('Cancel')
    expect(submitted).toEqual([])
  }

  await click('Parent setup')
  await submit('012345678901', '012345678901', 403)
  await submit(pin.toLowerCase(), pin.toLowerCase(), 403)
  await submit(pin, pin, 200)
  await click('I agree to private cloud saves')
  await click('Lock and exit')

  await click('Parent Mode')
  await submit(pin.replace(' ', ''), pin.replace(' ', ''), 403)
  await submit(pin, pin, 200)
  await click('Lock and exit')
  expect(submitted).toEqual(['012345678901', pin.toLowerCase(), pin, pin.replace(' ', ''), pin])
  expect(page.url()).toBe(baseURL + '/')
})

test('C01 C05 interrupted setup checks the original island before asking for consent again', async ({
  page,
  request,
  baseURL,
}) => {
  await emptyIsland(request, baseURL)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const unlock = async () => {
    await page.getByLabel('Parent PIN', { exact: true }).fill(pin)
    await click('Unlock')
  }
  await page.goto('/')
  await click('Parent setup')
  await unlock()
  const consent = 'I agree to private cloud saves'
  let writes = 0
  // First lose the request, then lose only the response after D1 commits.
  let committed = ''
  await page.route('**/api/parent/setup', async (route) => {
    writes++
    if (writes === 2) {
      const result = await route.fetch()
      expect(result.status()).toBe(200)
      committed = (await (await request.get('/api/game')).json()).profile_id
    }
    await route.abort()
  })
  await click(consent)
  await click('Check setup')
  await expect(page.getByRole('alert')).toContainText('No island was saved')
  expect(writes).toBe(1)
  await click(consent)
  // Simulate a family sign-in expiring before the parent checks the result.
  await page.route(
    '**/api/parent/family?*',
    (route) => route.fulfill({ status: 401, json: { error: 'Please renew family sign-in.' } }),
    { times: 1 },
  )
  await click('Check setup')
  await expect(page.getByRole('link', { name: 'Open family sign-in separately' })).toBeVisible()
  await expect(page.getByLabel('Parent PIN', { exact: true })).toHaveValue('')
  await unlock()
  await click('Check setup')
  await click('Lock and exit')
  await expect(page.getByRole('button', { name: 'Parent Mode', exact: true })).toBeVisible()
  expect(writes).toBe(2)
  expect(committed).toBeTruthy()
  expect((await (await request.get('/api/game')).json()).profile_id).toBe(committed)
})
