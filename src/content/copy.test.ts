import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import ts from 'typescript'
import badges from './badges.json'
import cosmetics from './cosmetics.json'
import milestones from './milestones.json'
import { bank, promptSchema } from './prompts'
import { needsCopyReview } from './copyRules'
import {
  bridgeFrame,
  checkpointStatus,
  childCopy,
  speechConfirmation,
  equippedLabel,
  clueLabel,
} from './copy'
import { categories, operators } from './operators'

function statements(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (value && typeof value === 'object') return Object.values(value).flatMap(statements)
  return []
}

// Scan literals and JSX, including alternative text, inaccessible states, and
// fallbacks. No fixture, saved record or child-supplied wording enters this check.
it('T55 T61: scan child copy, accessible names and adventure titles', () => {
  const files = [
    'content/copy.ts',
    'App.tsx',
    'Harbour.tsx',
    'IslandArt.tsx',
    ...readdirSync('src/child')
      .filter((name) => !name.includes('.test.') && /\.tsx?$/.test(name))
      .map((name) => 'child/' + name),
  ]
  const warnings: string[] = []
  for (const name of files) {
    const source = ts.createSourceFile(
      name,
      readFileSync('src/' + name, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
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
        if (!(name === 'App.tsx' && label === 'Unlock') && needsCopyReview(label))
          warnings.push(name + ' ' + label)
        if ((name === 'Harbour.tsx' || name.startsWith('child/')) && /[a-z]/i.test(label)) {
          const parent = ts.isJsxExpression(node.parent) ? node.parent.parent : node.parent
          const printed = ts.isJsxText(node) || ts.isJsxElement(parent) || ts.isJsxFragment(parent)
          const accessible =
            ts.isJsxAttribute(parent) &&
            ['aria-label', 'aria-description', 'title', 'alt', 'placeholder'].includes(
              parent.name.getText(source),
            )
          if (printed || accessible) warnings.push(name + ' move into copy.ts: ' + label)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  // The same lint covers all authored data, including optional labels and
  // operator questions that do not appear as literals in the JSX.
  const titles = [
    ...statements(childCopy),
    ...categories,
    ...Object.values(operators).flatMap((g) =>
      g.steps.flatMap((s) => [s.name.replaceAll('_', ' '), s.question]),
    ),
    ...bank.flatMap((p) => [p.prompt_text, ...p.tags]),
    ...badges.badges.map((b) => b.title),
    ...milestones.milestones.map((m) => m.name),
    ...cosmetics.pools.flatMap((p) => [p.name, ...p.options.map((o) => o.name)]),
  ]
  expect([...warnings, ...titles.filter(needsCopyReview)]).toEqual([])
})

it('T55 T61: review complete generated statements with neutral sample values', () => {
  const statements = [
    ...childCopy.bridge.roles.flatMap(([, route]) => [
      bridgeFrame({ route, name: '', known: '' }),
      bridgeFrame({ route, name: 'Ali', known: 'a leaf' }),
    ]),
    speechConfirmation('a leaf'),
    ...Object.values(childCopy.save).flatMap((status) => [
      checkpointStatus(status, true),
      checkpointStatus(status, false),
    ]),
    ...Object.entries(operators).flatMap(([genre, g]) =>
      g.steps.flatMap((step) =>
        [1, 2, 3].map((level) => clueLabel(childCopy.genres[genre as keyof typeof operators], step, level)),
      ),
    ),
    ...cosmetics.pools.flatMap((p) => p.options.map((item) => equippedLabel(p.name, item.name))),
  ]
  expect(statements.filter(needsCopyReview)).toEqual([])
  expect(checkpointStatus('You earned a badge.', false)).toBe('Not saved yet.')
})

it('T55 T61: flag pressure and spelling in interface text, topic text and topic tags', () => {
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
    'Your support level 3',
    'Your favourite color',
    'Choose a favorite',
    'Back to the harbor',
    'Better than last time!',
    'Write at least three ideas.',
    'You’re almost there!',
    'One more round for a flag.',
    'Play two rounds to get the flag.',
    'Play again',
    'Only ２ more ideas!',
    'Five seconds remaining',
    'Can you get five?',
    'Time’s up!',
    'New record!',
  ]) {
    expect(needsCopyReview(label), label).toBe(true)
    expect(promptSchema.safeParse({ ...bank[0], prompt_text: label }).success, label).toBe(false)
    expect(promptSchema.safeParse({ ...bank[0], tags: [label] }).success, label).toBe(false)
  }
  for (const label of [
    'Pick one you like.',
    'Choose your favourite colour.',
    'Practise at the harbour.',
    'Practice',
    'One word is enough.',
    'You can change it later.',
    'Choose later.',
    'Any idea is okay.',
    'You can stop here.',
  ])
    expect(needsCopyReview(label), label).toBe(false)
})
