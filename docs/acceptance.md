# Release checks for Isle Think of Something!

This is the evidence index for [release issue #40](https://github.com/5he11/isle-think-of-something/issues/40) and the [roadmap](https://github.com/5he11/isle-think-of-something/issues/1). Each T row links the original implementation owner and the test files to inspect. Some tests exercise several requirements together. A link identifies coverage. Record the outcome and remaining checks for each release separately.

## Initial implementation results

The 0.1.0 build passed a clean lockfile install, local D1 migrations, TypeScript and Vite with Node.js 24.22.3. Vitest ran 123 passing tests in 14 files. Playwright ran seven scenarios in each of Chromium 156.0.8078.79, Firefox 162.0.1 and WebKit 27.2 on Linux. The Chromium accessibility scenario brought the total to 22 passing scenarios. The test machine used a system Chromium binary and locally installed WebKit shared libraries. The Playwright host dependency check was skipped after supplying those libraries. All three engines launched and ran the scenarios.

The [family tests][family] include a private file download with the sensitive-pattern warning, a cancelled deletion, full removal, two restores and a comparison of the complete backup. The [additional flows][secondary] exercise quiet paper writing, hidden and disabled islands, keyboard exits and the first season following visit 55. Worker tests include a 150-round synthetic history, overlapping writes, stale edits and optional R2 in Miniflare. See the [parent tests][parent], [evidence tests][evidence] and [child tests][child] for consent, optional controls and speech with a simulated local engine. The optional integration review is [recorded separately](integrations.md).

[Report tests][reports] exercise filters, drill-down, overlapping periods, empty comparisons, optional raw writing, sensitive-pattern checks and cancellation. Chromium print checks on synthetic records produced five- and six-page versions with six monochrome bars. The [Worker tests][worker] cover upgrading an older database, restoring across a changed topic collection, retaining grouped ideas and paper observations, and invalidating consented timing measurements. Two devices competing for an unseen prompt can hold only one claim. Cancelling before display leaves no resumable round. See the [storage notes](storage.md) for the interruption case.

The [harbour](harbour.png) was captured before setup with no family record. The family scenario checks the first badge and a deferred choice. Session observations distinguish starting another visit from resuming. A parent records whether continuation was voluntary.

The [child language review](copy.md) checks wording on rendered screens, with unconfirmed ideas kept in memory. A [printable review worksheet](prompts.md#print-a-private-checklist) covers the full bank in 30 sets of ten and records no decisions. The [speech tests](../src/speech.test.ts) cover cancelled checks and missing local functionality. The browser test uses a simulated local engine, checks the device setting and verifies that the page makes no audio uploads.

The six cloud cases still need the live checks listed below. These passes establish local behaviour. No person has approved the built-in topics through these tests. Physical devices, real Access renewal, assistive technology, real speech hardware and a production workload remain outside the automated results.

## Accessibility checks in the browser suite

The [Chromium test][accessibility] uses axe-core 4.14.1 with WCAG 2.0, 2.1 and 2.2 A and AA rule tags available to the scanner. Playwright loads the scanner in its test browser. The game ships without it. The test also checks horizontal document overflow and any visible button below 40 CSS pixels in either dimension. The build passed all 147 inspections.

| Flow | States | Inspections |
| --- | --- | ---: |
| Island | Harbour, Explore and Explorer Book at widths of 320, 390, 720 and 1080 CSS pixels | 12 |
| Three activities | Mode, genre or character, topic, familiarity, generation, clue, selection, stretch, paper invitation, quiet writing and reveal or stopped screen at all four widths | 132 |
| Double text size | Harbour, mode selection and the stopped screen at 1080 CSS pixels | 3 |

[Keyboard tests][secondary] use Tab and Enter to reach the controls, enter a fragment, choose it and defer the first flag. They also cover early exits. Run the Chromium inspection alone with `npm run e2e -- accessibility.spec.ts --project=chromium` after building. Automated tests cannot establish WCAG conformance. Full browser zoom, screen-reader announcements, focus order with assistive technology and physical input still need the checks below. See the [safety rule mapping](SAFETY.md#maintaining-these-rules) when changing the activities.

## Reproduce the automated checks

Use a clean, disposable checkout with Node.js 24.15 or later in the 24.x series and the committed lockfile. Use synthetic records only. The Playwright suite resets its test profile. Never point it at a live family deployment or use a real PIN.

```sh
npm ci
cp -n .dev.vars.example .dev.vars
npm run check
npm test
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run e2e
```

The example variables are local fixtures. Use a fresh checkout if a private `.dev.vars` already exists. Installing browser system dependencies may require administrator access. The [Playwright configuration](../playwright.config.ts) starts a local Worker with the built assets, applies the migrations in an isolated database and uses one worker. Leave port 4216 free. The projects cover a touch tablet in Chromium, desktop Firefox and a narrow touch viewport in WebKit with reduced motion. To run one browser after building, use `npm run e2e -- --project=webkit`.

To investigate a specific rule, run a linked file directly, for example `npx vitest run src/adventure/adventure.test.ts`, or filter by a test name with `npm test -- -t T17`. Browser scenario names describe the flow and need not carry a T number. The [safety rules](SAFETY.md), [language review](copy.md), [prompt review](prompts.md) and [storage notes](storage.md) describe the intent and the checks that need a human.

## Original acceptance criteria

| ID | What to verify | Issue | Test files |
| --- | --- | --- | --- |
| T01 | Collect without choosing or ranking | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [ChildGame.test.tsx][child], [family.spec.ts][family] |
| T02 | Only the child’s done action opens selection | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [ChildGame.test.tsx][child], [rules.test.ts][rules] |
| T03 | Surprise me draws only from confirmed child ideas | [#19](https://github.com/5he11/isle-think-of-something/issues/19) | [ChildGame.test.tsx][child] |
| T04 | No timer or deadline appears during play | [#36](https://github.com/5he11/isle-think-of-something/issues/36) | [ChildGame.test.tsx][child], [copy.test.ts][copy] |
| T05 | An hour of idle time cannot advance play | [#5](https://github.com/5he11/isle-think-of-something/issues/5) | [rules.test.ts][rules], [ChildGame.test.tsx][child] |
| T06 | Stop takes priority, including during pauses and pending saves | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [rules.test.ts][rules], [ChildGame.test.tsx][child], [family.spec.ts][family], [Harbour.test.tsx][harbour], [secondary.spec.ts][secondary] |
| T07 | The stopped screen offers no encouragement to continue | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [Harbour.test.tsx][harbour], [family.spec.ts][family] |
| T08 | Skip allows a free choice and preserves eligibility | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [ChildGame.test.tsx][child], [adventure.test.ts][island] |
| T09 | Requesting help leaves milestone eligibility unchanged | [#6](https://github.com/5he11/isle-think-of-something/issues/6) | [adventure.test.ts][island] |
| T10 | Stop after exposure can commit a visit | [#6](https://github.com/5he11/isle-think-of-something/issues/6) | [adventure.test.ts][island], [worker.test.ts][worker] |
| T11 | No visit before exposure or from completion alone | [#6](https://github.com/5he11/isle-think-of-something/issues/6) | [adventure.test.ts][island] |
| T12 | At most one visit per round across repeated actions | [#6](https://github.com/5he11/isle-think-of-something/issues/6) | [adventure.test.ts][island], [worker.test.ts][worker] |
| T13 | Repeated requests keep the same committed event | [#9](https://github.com/5he11/isle-think-of-something/issues/9) | [worker.test.ts][worker] |
| T14 | Reload after commit preserves the visit and only one reveal | [#9](https://github.com/5he11/isle-think-of-something/issues/9) | [worker.test.ts][worker] |
| T15 | A failed batch rolls back round, exposure and island together | [#9](https://github.com/5he11/isle-think-of-something/issues/9) | [worker.test.ts][worker] |
| T16 | Changing performance inputs cannot change progress | [#6](https://github.com/5he11/isle-think-of-something/issues/6) | [adventure.test.ts][island] |
| T17 | Island state and timing cannot influence instructional support | [#28](https://github.com/5he11/isle-think-of-something/issues/28) | [evidence.test.ts][evidence] |
| T18 | No reward preview during generation | [#20](https://github.com/5he11/isle-think-of-something/issues/20) | [ChildGame.test.tsx][child] |
| T19 | Badge rules reject quality judgements | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island] |
| T20 | Badge rules reject idea-count thresholds | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island] |
| T21 | Badge rules reject independence or avoiding help | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island] |
| T22 | The first visit opens the flag after safe completion | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [worker.test.ts][worker], [family.spec.ts][family] |
| T23 | The child can defer a decoration | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [Harbour.test.tsx][harbour], [family.spec.ts][family] |
| T24 | Options stay available and can be changed | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [adventure.test.ts][island] |
| T25 | Thresholds and unlocks use no random loot | [#21](https://github.com/5he11/isle-think-of-something/issues/21) | [adventure.test.ts][island] |
| T26 | Progress has no streak condition | [#21](https://github.com/5he11/isle-think-of-something/issues/21) | [adventure.test.ts][island] |
| T27 | Long gaps preserve the world | [#21](https://github.com/5he11/isle-think-of-something/issues/21) | [adventure.test.ts][island] |
| T28 | Switching rewards off leaves learning records intact | [#24](https://github.com/5he11/isle-think-of-something/issues/24) | [worker.test.ts][worker], [Harbour.test.tsx][harbour], [secondary.spec.ts][secondary] |
| T29 | Re-enabling rewards restores the saved island | [#24](https://github.com/5he11/isle-think-of-something/issues/24) | [worker.test.ts][worker], [Harbour.test.tsx][harbour], [secondary.spec.ts][secondary] |
| T30 | Spelling, spaces and fragments survive unchanged | [#11](https://github.com/5he11/isle-think-of-something/issues/11) | [rules.test.ts][rules], [ChildGame.test.tsx][child], [family.spec.ts][family] |
| T31 | Measured clues use strategy questions only | [#16](https://github.com/5he11/isle-think-of-something/issues/16) | [ChildGame.test.tsx][child] |
| T32 | A third-person or observer route can finish without assuming personal experience | [#17](https://github.com/5he11/isle-think-of-something/issues/17) | [ChildGame.test.tsx][child], [secondary.spec.ts][secondary] |
| T33 | Unsafe, forced or unreviewed prompts are rejected | [#14](https://github.com/5he11/isle-think-of-something/issues/14) | [prompts.test.ts][topics] |
| T34 | Exact duplicate counts are reproducible and separate from manual grouping | [#11](https://github.com/5he11/isle-think-of-something/issues/11) | [rules.test.ts][rules], [evidence.test.ts][evidence] |
| T35 | New Adventure excludes previously exposed IDs, even after edits or deletion | [#29](https://github.com/5he11/isle-think-of-something/issues/29) | [prompts.test.ts][topics], [ChildGame.test.tsx][child], [worker.test.ts][worker] |
| T36 | Verbatim parent scribing preserves child provenance | [#11](https://github.com/5he11/isle-think-of-something/issues/11) | [ChildGame.test.tsx][child], [rules.test.ts][rules], [family.spec.ts][family] |
| T37 | Adult content and strategy reminders remain separate | [#11](https://github.com/5he11/isle-think-of-something/issues/11) | [ChildGame.test.tsx][child], [rules.test.ts][rules] |
| T38 | Timing is off by default and unrecorded latencies stay missing | [#38](https://github.com/5he11/isle-think-of-something/issues/38) | [rules.test.ts][rules], [ChildGame.test.tsx][child] |
| T39 | Timing cannot change rewards | [#38](https://github.com/5he11/isle-think-of-something/issues/38) | [adventure.test.ts][island] |
| T40 | Unobserved outcomes survive round trips as missing | [#4](https://github.com/5he11/isle-think-of-something/issues/4) | [rules.test.ts][rules], [evidence.test.ts][evidence] |
| T41 | Single-round deletion honours the selected island option | [#35](https://github.com/5he11/isle-think-of-something/issues/35) | [worker.test.ts][worker] |
| T42 | Delete all removes the family profile and linked data | [#35](https://github.com/5he11/isle-think-of-something/issues/35) | [worker.test.ts][worker] |
| T43 | Restore preserves wording, IDs and saved decorations | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker] |
| T44 | A repeated restore cannot duplicate rewards | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker] |
| T45 | The synthetic 1.0.0 backup migrates without losing history | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker] |
| T46 | Copy is available in Parent Mode and child requests for export are rejected | [#27](https://github.com/5he11/isle-think-of-something/issues/27) | [Parent.test.tsx][parent], [worker.test.ts][worker] |
| T47 | Copy, cancellation, clipboard failure and parent-marked submission differ | [#27](https://github.com/5he11/isle-think-of-something/issues/27) | [Parent.test.tsx][parent], [worker.test.ts][worker] |
| T48 | Round exports include the full adventure context | [#26](https://github.com/5he11/isle-think-of-something/issues/26) | [evidence.test.ts][evidence] |
| T49 | The participation caution accompanies portable records | [#26](https://github.com/5he11/isle-think-of-something/issues/26) | [evidence.test.ts][evidence], [Parent.test.tsx][parent] |
| T50 | Child controls have accessible names and support keyboard interaction | [#36](https://github.com/5he11/isle-think-of-something/issues/36) | [ChildGame.test.tsx][child], [secondary.spec.ts][secondary] |
| T51 | Reduced motion suppresses movement | [#36](https://github.com/5he11/isle-think-of-something/issues/36) | [Harbour.test.tsx][harbour], [secondary.spec.ts][secondary] |
| T52 | No more than three idea candidates at once | [#19](https://github.com/5he11/isle-think-of-something/issues/19) | [ChildGame.test.tsx][child] |
| T53 | No more than three decoration options at once | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [adventure.test.ts][island], [Harbour.test.tsx][harbour] |
| T54 | Completion, stretching and writing on paper remain optional | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [rules.test.ts][rules], [ChildGame.test.tsx][child], [secondary.spec.ts][secondary] |
| T55 | No instruction to repeat play for rewards | [#37](https://github.com/5he11/isle-think-of-something/issues/37) | [copy.test.ts][copy], [prompts.test.ts][topics], [ChildGame.test.tsx][child] |
| T56 | Stop never leads to a reward prompt or replay invitation | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [Harbour.test.tsx][harbour], [family.spec.ts][family] |
| T57 | An intentional clue request can be commemorated | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island], [worker.test.ts][worker] |
| T58 | An intentional Stop can be commemorated | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island], [worker.test.ts][worker] |
| T59 | Badge history cannot determine visits or milestones | [#23](https://github.com/5he11/isle-think-of-something/issues/23) | [adventure.test.ts][island] |
| T60 | The island continues into seasons beyond the last chapter | [#21](https://github.com/5he11/isle-think-of-something/issues/21) | [adventure.test.ts][island], [secondary.spec.ts][secondary] |
| T61 | Child-facing copy avoids ability labels | [#37](https://github.com/5he11/isle-think-of-something/issues/37) | [copy.test.ts][copy], [prompts.test.ts][topics], [ChildGame.test.tsx][child] |
| T62 | Learning Process and Adventure Engagement have separate views | [#31](https://github.com/5he11/isle-think-of-something/issues/31) | [Parent.test.tsx][parent], [evidence.test.ts][evidence] |
| T63 | No prohibited engagement or retention objective appears in source | [#32](https://github.com/5he11/isle-think-of-something/issues/32) | [evidence.test.ts][evidence] |
| T64 | The catalogue maps stable options to fixed pools | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [adventure.test.ts][island] |
| T65 | Reward rules versions survive serialisation and export | [#4](https://github.com/5he11/isle-think-of-something/issues/4) | [rules.test.ts][rules], [evidence.test.ts][evidence] |

[child]: ../src/child/ChildGame.test.tsx
[family]: ../e2e/family.spec.ts
[rules]: ../src/domain/rules.test.ts
[copy]: ../src/content/copy.test.ts
[harbour]: ../src/Harbour.test.tsx
[island]: ../src/adventure/adventure.test.ts
[worker]: ../worker/worker.test.ts
[evidence]: ../src/parent/evidence.test.ts
[topics]: ../src/content/prompts.test.ts
[parent]: ../src/parent/Parent.test.tsx
[reports]: ../src/parent/Reports.test.tsx
[secondary]: ../e2e/secondary.spec.ts
[access]: ../worker/access.test.ts
[accessibility]: ../e2e/accessibility.spec.ts

## Cloud scenarios

The [release checklist](https://github.com/5he11/isle-think-of-something/issues/40) defines C01–C06. The issue links below identify the features under test. Run any deployed checks with synthetic data in a private test environment. Preserve the production family record.

| ID | Related issues | Automated evidence | Outstanding checks on real services or devices |
| --- | --- | --- | --- |
| C01 | [#7](https://github.com/5he11/isle-think-of-something/issues/7), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#39](https://github.com/5he11/isle-think-of-something/issues/39) | [Access][access] verifies signed synthetic tokens, expiry, audience and refusal on two hostnames. [Worker][worker] covers the PIN gate, relocking, expiry and child permissions. | Verify the actual Access email allowlist, unauthorised device, one-time code, expiry and renewal in a second tab. Include every enabled hostname and confirm unused aliases are disabled. Renewing Access alone must leave Parent Mode locked. |
| C02 | [#8](https://github.com/5he11/isle-think-of-something/issues/8), [#9](https://github.com/5he11/isle-think-of-something/issues/9), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#25](https://github.com/5he11/isle-think-of-something/issues/25) | [Worker][worker] races two writes and checks that private notes survive stale submissions. [Family flow][family] moves a saved round to another browser context, adds a note, compares both copies in Parent Mode and checks the recovery file preview before discarding local changes. | Repeat across two physical devices. Check the same island, prompt exposures and historical notes after signing in again. |
| C03 | [#9](https://github.com/5he11/isle-think-of-something/issues/9), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [Queue][rules] retries stable IDs in order. [Worker][worker] deduplicates a repeated Stop. [Family flow][family] interrupts a save after Help and checks Stop, failure wording and retry. [Offline recovery][secondary] combines a simulated expired sign-in and quota response with browser offline mode. Reconnecting saves the exact words and Stop once without leaving the stopped screen. | Try an actual connection loss, stop immediately, inspect the warning before closing and retry in the same tab. Closing before confirmation can lose pending work. |
| C04 | [#3](https://github.com/5he11/isle-think-of-something/issues/3), [#7](https://github.com/5he11/isle-think-of-something/issues/7), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#39](https://github.com/5he11/isle-think-of-something/issues/39) | [Family flow][family] inspects request origins, checkpoint count while typing, route refresh and private cache headers. It validates the manifest and PNG dimensions and checks for unexpected browser storage, caches or service workers. [Access][access] checks the connection policy. [Worker][worker] checks session expiry. | Install from the protected origin, reopen from the home screen, expire Access and renew. Confirm an app update loads. Inspect requests, storage, caches and operational logs for personal text, unintended transmissions or an API response served from cache. |
| C05 | [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#34](https://github.com/5he11/isle-think-of-something/issues/34), [#35](https://github.com/5he11/isle-think-of-something/issues/35), [#44](https://github.com/5he11/isle-think-of-something/issues/44) | [Worker][worker] runs with no R2 binding, simulates D1 quota failure, reads a backup and exercises private R2 using Miniflare. It tests explicit consent, review, restore, expiry, stale previews, interrupted uploads and partial deletion. [Queue][rules] tests retry. | Confirm a parent can download a readable file from the core deployment. If the family has opted in separately, verify private bucket access, lifecycle rules and removal using disposable snapshots. Do not enable a paid service for this check. |
| C06 | [#14](https://github.com/5he11/isle-think-of-something/issues/14), [#15](https://github.com/5he11/isle-think-of-something/issues/15), [#29](https://github.com/5he11/isle-think-of-something/issues/29), [#31](https://github.com/5he11/isle-think-of-something/issues/31), [#32](https://github.com/5he11/isle-think-of-something/issues/32) | [Topics][topics] verifies counts, pools and unseen IDs. [Worker][worker] preserves exposure. [Evidence][evidence] distinguishes missing and zero and tests the comparison examples. [Parent][parent] checks panel separation. | Complete [human review](prompts.md). Compare filtered records at different support levels, including an empty period and interrupted observations. Confirm the printed and exported denominators agree with the selected records. |

## Checks that still need people

- **T04, T06, T50, T51 and T54.** Test all three activities and the island with keyboard only, touch and a screen reader. Inspect visible focus, spoken names, reading order, contrast, target size, 200% zoom, portrait and landscape. Try Stop while the on-screen keyboard is open, a clue is visible, a save is pending, paper mode is quiet and a decoration is offered. Repeat with reduced motion enabled in the app and in the operating system. Use the device list in [#36](https://github.com/5he11/isle-think-of-something/issues/36) to record gaps.
- **T07, T18, T33, T55, T56 and T61.** Read the actual combinations of prompt, clue, accessible label, dynamic feedback and save state aloud. Check failed saves, hidden rewards and all exits. The automated scans use a fixed vocabulary. They cannot assess tone, implied pressure, near duplicates or suitability for a particular child.
- **T41–T49 and T65.** In a disposable profile, exercise each deletion and cancellation path. Restore a known backup twice, compare exact text and IDs, inspect a CSV in the intended spreadsheet software and test blocked and permitted clipboard access. Check warnings and cautions in event downloads, full backups and comparison reports as well as individual records. Browser permission behaviour and a completed file download require separate confirmation.
- **T62 and T63.** Review new telemetry or data-flow changes manually. A source scan for prohibited names covers only those names. Parent observations about voluntary play and pressure are separate from learning evidence. Adventure progression records participation and exploration, not writing skill or mastery.

Record the revision, commands, browser and device versions, observed results and any open exceptions. Link the relevant evidence in each implementation issue before closing it. Keep personal records, credentials, Access identities and screenshots containing family details out of public reports.
