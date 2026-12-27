import { expect, test } from '@playwright/test'

import { testPin as pin } from './fixture'
const login = '/api/parent/login'

test('C01 Parent PIN preserves exact mixed characters during setup and sign-in', async ({
  page,
  request,
  baseURL,
}) => {
  if (baseURL !== 'http://127.0.0.1:4216') throw new Error('Local Playwright server required')
  // Each browser starts at setup on the disposable D1 database.
  if (await (await request.get('/api/game')).json()) {
    const auth = await request.post(login, { headers: { origin: baseURL }, data: { pin } })
    expect(auth.ok()).toBe(true)
    const reset = await request.post('/api/parent/delete-all', {
      headers: { origin: baseURL, 'X-Parent': (await auth.json()).token },
      data: { confirm: true },
    })
    expect(reset.ok()).toBe(true)
  }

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
