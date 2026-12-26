import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import ts from 'typescript'
import badges from './badges.json'
import cosmetics from './cosmetics.json'
import milestones from './milestones.json'
import { pressureWords, bank } from './prompts'
import { categories, operators } from './operators'

// Scan literals and JSX, including alternative text, inaccessible states, and
// fallbacks. No fixture, saved record or child-supplied wording enters this check.
it('T55 T61: scan child copy, accessible names and adventure titles', () => {
  const files = [
    'App.tsx',
    'Harbour.tsx',
    'IslandArt.tsx',
    ...readdirSync('src/child')
      .filter((name) => !name.includes('.test.') && /\.tsx?$/.test(name))
      .map((name) => 'child/' + name),
  ]
  const warnings: string[] = []
  for (const name of files) {
    const source = ts.createSourceFile(name, readFileSync('src/' + name, 'utf8'), ts.ScriptTarget.Latest)
    function visit(node: ts.Node) {
      if (
        ts.isJsxText(node) ||
        ts.isStringLiteralLike(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateTail(node)
      ) {
        const label = node.text.replace(/\s+/g, ' ').trim()
        // Parent Mode PIN button.
        if (!(name === 'App.tsx' && label === 'Unlock') && pressureWords.test(label))
          warnings.push(name + ' ' + label)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  // The same lint covers all authored data, including optional labels and
  // operator questions that do not appear as literals in the JSX.
  const titles = [
    ...categories,
    ...Object.values(operators).flatMap((g) =>
      g.steps.flatMap((s) => [s.name.replaceAll('_', ' '), s.question]),
    ),
    ...bank.flatMap((p) => [p.prompt_text, ...p.tags]),
    ...badges.badges.map((b) => b.title),
    ...milestones.milestones.map((m) => m.name),
    ...cosmetics.pools.flatMap((p) => [p.name, ...p.options.map((o) => o.name)]),
  ]
  expect([...warnings, ...titles.filter((t) => pressureWords.test(t))]).toEqual([])
  for (const label of [
    'Only 2 ideas',
    'Can you get 5?',
    'Think faster',
    '30 seconds left',
    'you moved up',
    'you dropped down',
    'You earned this because you were clever.',
    'You deserve this for finishing.',
    'Great job getting five ideas.',
    'You levelled up because you needed fewer clues.',
    'Only two more rounds to unlock...',
    'Come back tomorrow.',
    "Don't break your streak.",
    'best',
    'worst',
    'failed',
    'too slow',
    'beat your score',
    'not enough',
    'perfect',
    'mastered',
    'level up your writing',
    'genius',
    'cleverest',
    'advanced',
    'behind',
    'poor',
    'excellent',
    'gifted',
    'deficient',
    'master',
    'levelled up',
  ])
    expect(label).toMatch(pressureWords)
  for (const label of [
    'Pick one you like.',
    'You can change it later.',
    'Choose later.',
    'Any idea is okay.',
    'You can stop here.',
  ])
    expect(label).not.toMatch(pressureWords)
})
