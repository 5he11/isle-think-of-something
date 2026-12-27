// @vitest-environment jsdom
import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { bank } from './prompts'
import { reviewSheets } from '../parent/Prompts'

const render = () =>
  execFileSync(process.execPath, ['scripts/review-prompts.mjs', '--stdout'], { encoding: 'utf8' })
const output = render()
const doc = new DOMParser().parseFromString(output, 'text/html')

it('C06 the private review worksheet preserves each topic and its metadata once in genre and pool order', () => {
  const sheets = [...doc.querySelectorAll<HTMLElement>('.sheet')]
  expect(sheets).toHaveLength(30)
  expect(reviewSheets).toHaveLength(sheets.length)
  const topics = [...doc.querySelectorAll('.sheet tbody tr')]
  expect(topics).toHaveLength(300)
  const expected = ['story', 'opinion', 'description'].flatMap((genre) =>
    ['training', 'measured', 'transfer_probe'].flatMap((pool) =>
      bank
        .filter((p) => p.genre === genre && p.training_or_probe === pool)
        .sort((a, b) => a.prompt_id.localeCompare(b.prompt_id, 'en-GB', { numeric: true })),
    ),
  )
  expect(topics.map((row) => row.querySelector('strong')!.textContent)).toEqual(
    expected.map((p) => p.prompt_text),
  )
  for (const [index, section] of sheets.entries()) {
    const rows = [...section.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(10)
    expect(reviewSheets[index].topics.map((p) => p.prompt_id + 'v' + p.prompt_version)).toEqual(
      rows.map((row) => row.querySelector('th')!.textContent),
    )
    for (const [i, row] of rows.entries()) {
      const p = expected[index * 10 + i]
      expect(section.dataset.genre).toBe(p.genre)
      expect(section.dataset.pool).toBe(p.training_or_probe)
      expect(row.querySelector('th')!.textContent).toBe(p.prompt_id + 'v' + p.prompt_version)
      const details = row.querySelector('td small')!.textContent
      for (const value of [
        p.knowledge_requirement,
        p.hypothetical_distance_default.replaceAll('_', ' '),
        p.emotional_valence,
        ...p.tags,
      ]) {
        expect(details).toContain(value)
      }
      expect(row.querySelectorAll('.box')).toHaveLength(2)
    }
    expect(section.querySelector('.reserved') !== null).toBe(section.dataset.pool === 'transfer_probe')
  }
})

it('C06 blank review sheets have no data collection, scripts, contact addresses or external resources', () => {
  expect(render()).toBe(output)
  expect(doc.documentElement.lang).toBe('en-GB')
  expect(
    doc.querySelectorAll('script, input, form, textarea, select, [src], [checked], [contenteditable]'),
  ).toHaveLength(0)
  expect(
    doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content'),
  ).toContain("default-src 'none'")
  expect(doc.body.textContent).not.toMatch(/[\w.-]+@[\w.-]+\.[a-z]+/i)
  expect(doc.body.textContent).toContain('cannot record decisions or change the game')
  expect(doc.querySelectorAll('#index table a')).toHaveLength(9)
  for (const link of doc.querySelectorAll('a')) {
    const href = link.getAttribute('href')!
    expect(href).toMatch(/^#(index|sheet-\d+)$/)
    expect(doc.querySelector(href)).toBeTruthy()
  }
  expect(doc.querySelectorAll('.sheet caption')).toHaveLength(30)
  expect(bank.every((p) => p.review_status === 'pending')).toBe(true)
})
