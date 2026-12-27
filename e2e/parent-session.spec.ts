import { expect, test } from '@playwright/test'
import { freshFamily, testPin } from './fixture'

test('C01 T50 keyboard focus follows sign-in renewal and a slow first Parent Mode unlock', async ({
  page,
  request,
  baseURL,
}) => {
  await freshFamily(request, baseURL, {})
  const press = (name: string) => page.getByRole('button', { name, exact: true }).press('Enter')
  const pin = page.getByLabel('Parent PIN', { exact: true })
  const renewal = page.getByRole('link', { name: 'Open family sign-in separately' })
  await page.goto('/')
  await press('Parent Mode')
  await page.route(
    '**/api/parent/login',
    (route) => route.fulfill({ status: 403, contentType: 'text/html', body: 'Sign in again' }),
    { times: 1 },
  )
  await pin.fill(testPin)
  await press('Unlock')
  await expect(renewal).toBeFocused()
  await expect(pin).toHaveValue('')
  await page.keyboard.press('Tab')
  await expect(pin).toBeFocused()

  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/assets/Parent-*.js', async (route) => {
    await held
    await route.continue()
  })
  try {
    await pin.fill(testPin)
    await press('Unlock')
    await expect(page.getByText('Opening Parent Mode…')).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Parent Mode' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Lock and exit' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Parent Mode', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})
