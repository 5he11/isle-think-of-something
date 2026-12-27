// Compare the documented acceptance rows with names collected by the two test runners.
// This lists test definitions. Only the actual test runs can establish results.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const guide = readFileSync(resolve(root, 'docs/acceptance.md'), 'utf8')
const refs = new Map(
  Array.from(guide.matchAll(/^\[([^\]]+)\]: (.+)$/gm), ([, label, path]) => [
    label,
    resolve(root, 'docs', path.trim()),
  ]),
)
const expected = (prefix, count) =>
  Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, '0'))
const ids = [...expected('T', 65), ...expected('C', 6)]
const requested = process.argv.slice(2).map((id) => id.toUpperCase())
if (requested.some((id) => !ids.includes(id))) {
  console.error('Choose IDs from T01 to T65 or C01 to C06.')
  process.exit(1)
}

// Resolve the installed CLIs directly so listing never installs a missing package.
const require = createRequire(import.meta.url)
function list(pkg, bin, args) {
  const manifest = require.resolve(pkg + '/package.json')
  const cli = resolve(dirname(manifest), require(manifest).bin[bin])
  return JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' }))
}
const tests = list('vitest', 'vitest', ['list', '--json']).map((test) => ({
  ...test,
  file: resolve(root, test.file),
}))
const browser = list('@playwright/test', 'playwright', ['test', '--list', '--reporter=json'])
function addSuite(suite) {
  for (const spec of suite.specs) {
    tests.push({ name: spec.title, file: resolve(browser.config.rootDir, spec.file), location: spec })
  }
  suite.suites?.forEach(addSuite)
}
browser.suites.forEach(addSuite)

const rows = guide.split('\n').filter((row) => /^\| [TC]\d+ \|/.test(row))
const problems = []
for (const id of ids) {
  const matches = rows.filter((row) => row.startsWith('| ' + id + ' |'))
  if (matches.length !== 1) {
    problems.push(id + ' needs one row. Found ' + matches.length + '.')
    continue
  }
  const files = new Set()
  for (const [, key] of matches[0].matchAll(/\]\[([^\]]+)\]/g)) {
    const file = refs.get(key)
    if (!file || !existsSync(file)) problems.push(id + ' has a broken file reference [' + key + '].')
    else files.add(file)
  }
  const named = tests.filter(
    (test) => files.has(test.file) && test.name.match(/\b[CT]\d{2}\b/g)?.includes(id),
  )
  if (!named.length) problems.push(id + ' has no linked test title containing that ID.')
  if (requested.includes(id)) {
    for (const test of named) {
      console.log(id, relative(root, test.file) + ':' + test.location.line, test.name)
    }
  }
}
if (rows.length !== ids.length)
  problems.push('Expected ' + ids.length + ' acceptance rows. Found ' + rows.length + '.')
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
} else {
  console.log('All 65 original criteria and six cloud scenarios link to named tests. No tests were run.')
}
