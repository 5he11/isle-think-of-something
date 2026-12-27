import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'
import type { AxeResults } from 'axe-core'

export const axe = fileURLToPath(import.meta.resolve('axe-core/axe.min.js'))

// Axe is a test-only dependency. No script or external resource is added to the deployed Worker.
export async function inspectLayout(page: Page, step: string) {
  const findings = await page.evaluate(async () => {
    await document.fonts.ready
    const scanner = window as unknown as {
      axe: { run: (root: Document, options: unknown) => Promise<AxeResults> }
    }
    const result = await scanner.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    const small = [...document.querySelectorAll('button')].filter(
      (b) => b.getClientRects().length && (b.offsetWidth < 40 || b.offsetHeight < 40),
    )
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      small: small.map((b) => b.textContent),
      violations: result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    }
  })
  expect.soft(findings, step).toEqual({ overflow: false, small: [], violations: [] })
}
