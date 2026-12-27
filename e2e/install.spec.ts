import { chromium, expect, test } from '@playwright/test'
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('C04 Chromium installs and launches the game in a disposable standalone window', async ({
  browserName,
  baseURL,
}) => {
  test.skip(
    browserName !== 'chromium' || process.platform !== 'linux',
    'Uses Chromium CDP and Linux XDG isolation',
  )
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) throw new Error('Loopback Worker required')
  const manifestId = baseURL + '/'
  const root = await mkdtemp(join(tmpdir(), 'isle-install-'))
  const home = join(root, 'home')
  try {
    // Chromium needs a regular profile for installation. Keep it entirely separate
    // from the desktop, with an empty tool path and no writable shortcut locations.
    await mkdir(home)
    for (const folder of ['bin', 'cache', 'runtime', 'tmp'])
      await mkdir(join(root, folder), { mode: 0o700 })
    const blocked = ['Desktop', 'config', 'data']
    for (const name of blocked) await writeFile(join(home, name), '', { mode: 0o400 })
    await chmod(home, 0o500)
    const system = '/usr/lib/chromium/chromium'
    const context = await chromium.launchPersistentContext(join(root, 'profile'), {
      executablePath: existsSync(system) ? system : chromium.executablePath(),
      headless: true,
      viewport: null,
      env: {
        HOME: home,
        PATH: join(root, 'bin'),
        TMPDIR: join(root, 'tmp'),
        XDG_CONFIG_HOME: join(home, 'config'),
        XDG_DATA_HOME: join(home, 'data'),
        XDG_DESKTOP_DIR: join(home, 'Desktop'),
        XDG_CACHE_HOME: join(root, 'cache'),
        XDG_RUNTIME_DIR: join(root, 'runtime'),
        DBUS_SESSION_BUS_ADDRESS: 'unix:path=' + join(root, 'no-bus'),
      },
    })
    try {
      const page = await context.newPage()
      await page.goto(manifestId)
      const session = await context.newCDPSession(page)
      const { manifest, errors } = await session.send('Page.getAppManifest')
      expect(errors).toEqual([])
      expect(manifest).toMatchObject({
        id: manifestId,
        startUrl: manifestId,
        scope: manifestId,
        name: 'Isle Think of Something!',
      })
      expect(manifest.display).toMatch(/^k?standalone$/i)
      expect((await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])

      await session.send('PWA.install', { manifestId, installUrlOrBundleUrl: manifestId })
      try {
        // Chromium's URL install can default to a tab. Choose the window setting
        // in this profile before checking the installed app's real display mode.
        await session.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' })
        const [app] = await Promise.all([
          context.waitForEvent('page'),
          session.send('PWA.launch', { manifestId }),
        ])
        await expect(app).toHaveURL(manifestId)
        const title = app.getByRole('heading', { level: 1 })
        await expect(title).toHaveAccessibleName('Isle Think of Something!')
        await app.reload()
        await expect(title).toHaveAccessibleName('Isle Think of Something!')
        expect(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches)).toBe(true)
      } finally {
        await session.send('PWA.uninstall', { manifestId })
      }
    } finally {
      await context.close()
    }
    expect((await readdir(home)).sort()).toEqual(blocked)
  } finally {
    await chmod(home, 0o700)
    await rm(root, { recursive: true, force: true })
  }
})
