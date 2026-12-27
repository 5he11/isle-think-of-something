import { existsSync } from 'node:fs'
import { isAbsolute } from 'node:path'

// The zoom and installation scenarios start their own persistent browser.
// Keep all three launch sites on the chosen build, including Chrome and Edge.
export function chromiumExecutable(system = '/usr/bin/chromium') {
  const requested = process.env.ISLE_CHROMIUM_EXECUTABLE
  if (!requested) return existsSync(system) ? system : undefined
  if (!isAbsolute(requested) || !existsSync(requested)) {
    throw new Error('Set ISLE_CHROMIUM_EXECUTABLE to the absolute path of a browser executable.')
  }
  return requested
}
