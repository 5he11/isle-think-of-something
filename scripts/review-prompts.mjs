// Generate a blank worksheet from the built-in bank. No server, session or family data is used.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const genres = { story: 'Story', opinion: 'Opinion', description: 'Description and information' }
const pools = {
  training: ['Training', 60],
  measured: ['Measured', 20],
  transfer_probe: ['New Adventure · reserved', 20],
}
const modes = { idea_basket: 'Idea Basket', context_bridge: 'Story Portal', change_lab: 'Change Lab' }
const html = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const ids = new Set()
const texts = new Set()
const sheets = []
const index = []
const perPage = 10

for (const [genre, title] of Object.entries(genres)) {
  const file = new URL(`../src/content/prompts.${genre}.json`, import.meta.url)
  const bank = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(bank.length, 100)
  for (const p of bank) {
    assert.equal(p.genre, genre)
    assert.equal(p.review_status, 'pending', 'Generate from the pending built-in packs only.')
    assert.equal(p.age_band, '7-9')
    assert.equal(p.author_source, 'Isle Think of Something!')
    assert.equal(p.safe_for_default_bank, true)
    assert.equal(p.first_person_requirement, false)
    for (const risk of ['harm', 'injury', 'death', 'bullying', 'fear', 'loss'])
      assert.equal(p['contains_' + risk], false)
    assert.match(p.prompt_id, /^[a-zA-Z0-9_-]+$/)
    assert.match(p.prompt_version, /^\d+\.\d+\.\d+$/)
    assert.ok(
      p.prompt_text?.trim() && !ids.has(p.prompt_id) && !texts.has(p.prompt_text),
      'Missing or duplicate topic.',
    )
    ids.add(p.prompt_id)
    texts.add(p.prompt_text)
  }
  const links = []
  for (const [pool, [name, count]] of Object.entries(pools)) {
    const ordered = bank
      .filter((p) => p.training_or_probe === pool)
      .sort((a, b) => a.prompt_id.localeCompare(b.prompt_id, 'en-GB', { numeric: true }))
    assert.equal(ordered.length, count)
    const first = sheets.length + 1
    for (let start = 0; start < count; start += perPage) {
      const topics = ordered.slice(start, start + perPage)
      const activities = topics[0].mode_compatibility
      for (const p of topics) assert.deepEqual(p.mode_compatibility, activities, 'Sheet activities differ.')
      assert.ok(activities.every((m) => Object.hasOwn(modes, m)))
      const number = sheets.length + 1
      sheets.push(`<section aria-labelledby="title-${number}" id="sheet-${number}" class="sheet" data-genre="${genre}" data-pool="${pool}">
        <div class="running"><a href="#index">Isle Think of Something!</a><span>Sheet ${number} of 30</span></div>
        <h2 id="title-${number}">${title} <span> / ${name}</span></h2>
        <p class="meta">${activities.map((m) => modes[m]).join(' · ')} &nbsp; / &nbsp; Ages 7–9 &nbsp; / &nbsp; Review pending</p>
        ${pool === 'transfer_probe' ? '<p class="reserved">Adults only. Keep these questions unseen by the child.</p>' : ''}
        <table>
          <caption class="sr">Topics ${start + 1} to ${start + perPage} of ${count}. Mark decisions on paper.</caption>
          <thead><tr><th scope="col">Topic ID</th><th scope="col">Wording and context</th><th scope="col">Ready</th><th scope="col">Revisit</th></tr></thead>
          <tbody>${topics
            .map(
              (p) => `<tr>
            <th scope="row">${html(p.prompt_id)}<small>v${html(p.prompt_version)}</small></th>
            <td><strong>${html(p.prompt_text)}</strong><small>${html(p.knowledge_requirement)} · ${html(p.hypothetical_distance_default.replaceAll('_', ' '))} · ${html(p.emotional_valence)} · ${p.tags.map(html).join(', ')}</small></td>
            <td><span class="box" aria-hidden="true"></span></td><td><span class="box" aria-hidden="true"></span></td>
          </tr>`,
            )
            .join('')}</tbody>
        </table>
        <p class="notes">Notes for this sheet</p>
      </section>`)
    }
    links.push(`<td><a href="#sheet-${first}">Sheets ${first}–${sheets.length}</a></td>`)
  }
  index.push(`<tr><th scope="row">${title}</th>${links.join('')}</tr>`)
}

const css = readFileSync(new URL('./review-prompts.css', import.meta.url), 'utf8')
const document = `<!doctype html>
<html lang="en-GB"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Isle Think of Something! · Parent topic review</title>
<style>${css}</style>
</head><body><main>
<section id="index" aria-labelledby="heading">
  <div class="running"><span>Isle Think of Something!</span><span>Parent copy · Keep private</span></div>
  <h1 id="heading">Topic review</h1>
  <p class="intro">Read these questions privately before play. The child supplies the words, the ideas and the ending. A spoken fragment can be enough to get started.</p>
  <h2>Choose a set</h2>
  <p>Each sheet contains ten topics. Print the pages you need or save a private PDF. Keep the reserved questions out of practice and away from the child.</p>
  <table>
    <caption>300 topics across 30 sheets, following this guide</caption>
    <thead><tr><th scope="col">Collection</th><th scope="col">Training</th><th scope="col">Measured</th><th scope="col">Reserved</th></tr></thead>
    <tbody>${index.join('')}</tbody>
  </table>
  <h2>Read each topic aloud</h2>
  <ol>
    <li><b>Clarity.</b> Could a child aged seven to nine understand the British English wording and begin in a few words?</li>
    <li><b>Choice.</b> Can they answer in their own way, use a character or watch as an observer? Look for pressure to disclose personal experiences or give one particular answer.</li>
    <li><b>Comfort.</b> Look for implied fear, harm, injury, bullying, loss, danger or conflict. Consider what this child may find upsetting.</li>
    <li><b>Context.</b> Check the knowledge needed, starting perspective, emotional tone and tags below each question. Check the activities at the top of the sheet.</li>
    <li><b>Variety.</b> Compare similar subjects across the sets. Changing one detail may still leave two questions asking for the same idea.</li>
  </ol>
  <h2>Mark your paper copy</h2>
  <p>Tick <b>Ready</b> or <b>Revisit</b> on paper. Note any question IDs to check again. This blank worksheet cannot record decisions or change the game.</p>
  <p>If any topic needs another look, leave the bank off. You can use individual family topics instead. Only when all 300 are suitable, open <b>Parent Mode → Prompts</b>, tick the approval box and choose <b>Save bank review</b>.</p>
  <p class="source">Source · Isle Think of Something! built-in library. All topics await review. The source flags list no required first-person experience, harm, death, injury, bullying, fear or loss. Please check the wording yourself.</p>
</section>
${sheets.join('\n')}
</main></body></html>\n`

if (process.argv[2] === '--stdout') process.stdout.write(document)
else {
  const path = fileURLToPath(new URL('./prompt-review.local.html', import.meta.url))
  writeFileSync(path, document, { mode: 0o600 })
  console.log('Blank checklist for 300 topics. Open this local file to print it.')
  console.log(path)
}
