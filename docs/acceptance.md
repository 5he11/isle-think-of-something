# Release checks for Isle Think of Something!

This is the evidence index for [release issue #40](https://github.com/5he11/isle-think-of-something/issues/40) and the [roadmap](https://github.com/5he11/isle-think-of-something/issues/1). Each T row links the original implementation owner and the test files to inspect. Some tests exercise several requirements together. A link identifies coverage. Record the outcome and remaining checks for each release separately.

## Verification results

### Merged restore and accessibility source

[PR #49](https://github.com/5he11/isle-think-of-something/pull/49) merged into main as `f27022ea798091a53e2adea8f1a421432337f555`, with exact tree `a718a8628f4cb471dcdb9941af114615d02faa6d` matching the independently reviewed head `ae3d9304fe2ac47256e2046bd0b63f5a8c5490dc`. [Code/security and eligible formal approval](https://github.com/5he11/isle-think-of-something/pull/49#pullrequestreview-6519728367) were verified before the source-only squash. A restore now begins a new generation; same-revision stale saves and receipt replays cannot silently overwrite a restored copy. [Worker][worker], [device][devices] and [offline restore queue][restored-queue] regressions verify this, including retaining the local draft privately after a conflicting restore. See [storage](storage.md#deletion-and-restore).

The earlier exact application tree at `de3ba15c45d3f132596da906d9e78005f4f2ae24` passed TypeScript/Vite, **213/213** Vitest cases (20 files), **35** compiled Worker requests (one synthetic JWKS lookup, no external requests) and all **71** acceptance-index mappings. The local browser result was 107 distinct passing cases: 37 Chromium standard headless-shell, 35 Firefox and 35 WebKit, with 10 supplemental WebKit keyboard repeats. The two non-Chromium cached-history variants are intentionally inapplicable. A separate regular Chrome case initially refused to start in the cloud sandbox; shell limitations were not counted as passes. Original local files were lost when the workspace reset; the retained [PR evidence and review](https://github.com/5he11/isle-think-of-something/pull/49#pullrequestreview-6519728367) document the actual reported local outcomes and their limits. The final head differs only in the installation test's crash-reporter argument/comments, not the tested application, other assertions or blocked test paths.

All 110 applicable unique browser scenarios have a passing result across the combined runs:

| Browser | Distinct passing cases |
| --- | ---: |
| Firefox 162.0.1 | 35 |
| WebKit 27.2 | 35 |
| Chrome for Testing 161.0.8219.4 (shell + regular Chrome) | 40 |

- [Native regular Chrome QA, run 52066416803](https://github.com/5he11/isle-think-of-something/actions/runs/52066416803) checked the exact earlier source/tree, archive checksum and loopback-only environment. Actual 200% profile zoom and cached Back/logout passed. Installation stopped at browser startup due to Crashpad's blocked database path; the job failed and no installation pass was counted.
- [Native regular Chrome PWA-only QA, run 52066788699](https://github.com/5he11/isle-think-of-something/actions/runs/52066788699) used the exact final head/tree and same checksum. The native installation, standalone display, reload, uninstall and no-shortcut assertions all passed. The change to the synthetic test context disables the crash reporter without relaxing blocked XDG paths, assertion coverage or application behavior.

Both hosted runs were one-shot, separately scoped synthetic QA and **not native required check statuses on the PR head**. The app and compiled Worker were not deployed to the family environment. [PR #50](https://github.com/5he11/isle-think-of-something/pull/50) subsequently documented the [review and approval process](pr-approval-handoff.md), without changing the runtime or activating native rules/CI.

#### Additional mixed-engine handoff rehearsal

On 27 December 2026 the exact merged main `63bd99b8090f5aee302b0057e7437ac244ffeee0` (tree `04412a5b9a03f538273fc32a62d71bf719018ba2`) passed a fresh TypeScript/Vite build and all three [mixed-engine C02 cases](../e2e/devices.spec.ts). The test used pinned Firefox 162.0.1 desktop and WebKit 27.2 touch contexts sharing only disposable loopback D1, not the physical devices or live Access. The cases were: shared island/history and stale note refusal (8.6s); stale settings/topic withdrawal refused (7.1s); restored round rejects old same-revision review and serialises fresh edits (7.2s). **3/3 passed** (31.4s including startup). Reproduce with `ISLE_WEBKIT_TABLET=1 npm run e2e -- --project=firefox e2e/devices.spec.ts` after the [documented local build](private-qa-plan.md#local-automated-rehearsal-remains-the-default); the cloud host used the bundled headless WPE libraries (GTK validation skipped) and disabled optional network lookups/telemetry. These are additional mixed-engine passes, not three extra unique cases in the 110-case matrix, and not physical device evidence.

### Owner-confirmed physical QA and disposal

The owner selected separate, temporary protected QA after learning that even Practice visits can permanently advance a real island. [PR #52](https://github.com/5he11/isle-think-of-something/pull/52) merged at `dd647b1dc405cceaeb2517df04d4981f37633474`, exact reviewed tree `69f5a7b99eb343d0deaa8422bb4b77f71e165aa6` with [eligible independent approval](https://github.com/5he11/isle-think-of-something/pull/52#pullrequestreview-6520980891); its three Markdown changes do not change or deploy the runtime. The earlier proposed production test/release was superseded before any production upload.

On 28 December NZDT the reviewed #49-equivalent application (runtime source `63bd99b8090f5aee302b0057e7437ac244ffeee0`, later source changes docs-only) was verified on the separately approved free, protected QA Worker. The agent verified all nine compiled server modules by SHA256 on provider readback and 17 client assets through the official upload manifest. The distinct QA D1 received the three committed migrations: 12 expected schema tables, one schema-valid invented test-only profile with zero visits and all other tables empty before testing. The QA-only all-traffic Access application used a distinct audience, private test-only PIN, one-time-code sign-in and the same narrow permitted parent criteria, without changing production. Six unsigned shell, manifest, JS, icon and child/parent API requests each redirected to the expected Access issuer before the adult received the private test address. No response body, real credentials or family record was inspected by the agent. Previews and extra routes were off, and production metadata was unchanged. The owner's Free plan and unused quota confirmation is not a provider billing or measured usage report. This was a separately approved QA operation, not native CI or production release.

After receiving the [adult checklist](device-checks.md), the owner reported testing without any issue and explicitly accepted and confirmed the result. The response is **owner-reported acceptance** of the non-optional sections A/B/D: the scoped physical accessibility checks (T50, [#36](https://github.com/5he11/isle-think-of-something/issues/36)) and two-device saved-idea/parent-note/stale-write handoff (C02, [#40](https://github.com/5he11/isle-think-of-something/issues/40)). No per-step transcript, particular hardware, OS, browser version, or complete platform matrix was supplied, and the agent did not observe the signed-in tests or read their records. Do not claim those specifics, universal accessibility or WCAG conformance. The conditional optional speech exercise C was not separately reported; an actual local-only offline transcript/correction/active capture and platform retention result remain unverified in [#45](https://github.com/5he11/isle-think-of-something/issues/45). E, the separately deferred natural live family Access renewal, is not established by short QA testing.

After the owner confirmed test completion, the previously authorised temporary QA route was disabled and only the verified distinct QA Worker (including temporary PIN/version resources), QA Access application and QA D1 were removed. Read-only provider inventories confirmed all three absent with no QA custom/zone route; the prior inventory of three Workers, one D1 and one Access application was restored. Production remained on the earlier version 19 with unchanged deployment, route, D1 binding, secret names/types and Access app/policy metadata; no real family records were touched. Active deletion is verified, not complete immediate erasure of possible historical provider retention. No QA address, credentials or user records are retained here. Do not reopen/recreate the disposed QA site to repeat accepted checks without a new scoped need and authorisation.

**Status:** 46 of 47 implementation/review issues now meet their acceptance criteria. #36 is completed on the owner's explicit acceptance of the applicable physical checklist plus automated evidence. C02 was already accepted; the owner subsequently reported **pass** for the separate ordinary-use natural live Access renewal checklist (C01/C04), so #40's final outstanding acceptance criterion is met. Record tracker closure after the reviewed evidence update is integrated. Optional #45 remains open: actual iPad capability-only testing found the native explicit local-only speech controls missing; offline synthetic computation passed but actual recognition and platform audio criteria remain unverified. #1 remains the roadmap. No previously accepted check needs repeating. No new family release, induced live test, real-data inspection or configuration change was performed.

### Owner-confirmed natural renewal and iPad feasibility

On 28 December 2026 NZDT the owner received the ordinary-use renewal checklist: renew the naturally requested email sign-in, confirm the same island opens and verify Parent Mode still needs a fresh PIN. The owner replied “for #2: pass”. This is owner-reported acceptance of the delivered checklist (C01/C04), not agent-observed timing, a forced expiry, a family-record audit or a new deployment. It completes #40 alongside earlier C02/C03/C05/C06 and T01–T65 evidence. The user need not repeat sign-in or logout.

The owner also supplied the actual result of the separate [capability-only iPad check](ipad-speech-feasibility.md), on owner-reported iPadOS 27.2.1/Safari. Explicit local-only speech API: required controls missing. Audio input API and AudioWorklet present. Single-thread Worker/WASM calculation passed with invented numbers; SIMD validated. No microphone, speech recognition or model used. This is device-reported capability, not a recognition, audio-retention or game acceptance result. The dedicated static public test project was deleted on the owner's explicit scoped selection after the result. Provider inventory confirmed that exact project absent, the other Pages project and all three existing Workers remained, and the original private game deployment/version was unchanged. No repeat device request, new QA, model, microphone, third-party speech service or family release. See #45 for the remaining optional scope.

### Earlier browser baseline

The [browser history fix](#restoring-parent-mode-from-browser-history) passed the TypeScript and Vite build and 210 Vitest tests in 20 files with Node.js 24.22.3. The expanded [compiled Worker checks](#signed-sessions-in-the-compiled-worker) passed 35 requests. All 94 applicable Playwright cases in 17 files passed on Linux against the same build.

| Browser | Cases passed |
| --- | ---: |
| Chromium 156.0.8078.79 | 34 of 34 |
| Firefox 162.0.1 | 30 of 30 |
| WebKit 27.2 | 30 of 30 |

The browser results combine 22 parent and recovery cases, one Chromium history case, two groups of 32 and 36 remaining cases and three new backup cases. Each browser, file and test title counts once. The history test enables Chromium's native back/forward cache and excludes Firefox and WebKit. It also passed separately in Chrome for Testing 159 and Edge 159. All three confirmed two restorations from memory and refusal of the old session by the local Worker. All runs used disposable local databases and invented data. The private family database was not used for testing.

The earlier [Stop and session update](#stop-enlarged-text-and-delayed-replies) passed 207 Vitest tests and 90 Playwright cases.

The previous [observation recovery update](#observations-private-previews-and-sign-in) passed 201 Vitest tests and 78 Playwright cases. The Chromium slow-save test initially failed to find the filled note by label. Its accessibility tree showed the disabled text box and the note. Selecting the text box by role and accessible name resolved the lookup. Both observation tests then passed on all three engines.

The T01–T65 rows match the 27 implementation owners listed in #40. Each of those issues includes the assigned IDs and links to test evidence. The [index check](#reproduce-the-automated-checks) matched all 71 rows, including C01–C06, with named tests in linked files. The remaining physical and live checks are listed below.

The earlier speech and focus update passed 19 targeted Playwright runs. These covered keyboard speech review with simulated words in five Linux browsers, keyboard focus and touch in Chromium, Firefox and WebKit, and the 147 accessibility inspections and 200% zoom in Chromium.

On the earlier baseline build Playwright ran 18 scenarios in each of Chromium 156.0.8078.79, Firefox 162.0.1 and WebKit 27.2 on Linux. Chromium also ran the accessibility scan, 200% zoom and installation scenarios. All 57 browser scenarios passed in two groups, each using its own local Worker and disposable D1 database. The test machine used a system Chromium binary and locally installed WebKit shared libraries. The Playwright host dependency check was skipped after supplying those libraries. All three engines launched and ran the scenarios.

The [family tests][family] include a private file download, cancellation, deletion and two restores. [Download and recovery tests][backup] check CSV quoting, Markdown, JSON, a full backup, grouping and the equipped flag. A simulated clipboard denial and retry leave the system clipboard untouched. An invalid file cannot replace a profile. The test restores a synthetic older backup and then the downloaded file twice, checking every field and reward ID. For T42, the [Worker test][worker] populates a disposable database and checks 12 counts before and after deletion, including observations, topic reservations, deletion markers and parent sessions. All fall to zero and the previous parent session is refused. The [additional flows][secondary] exercise quiet paper writing, hidden and disabled islands, keyboard exits and the first season following visit 55. Worker tests include a 150-round synthetic history, overlapping writes, stale edits and optional R2 in Miniflare. See the [parent tests][parent], [evidence tests][evidence] and [child tests][child] for consent, optional controls and speech with a simulated local engine. The optional integration review is [recorded separately](integrations.md).

[Report tests][reports] exercise filters, drill-down, overlapping periods, empty comparisons, optional raw writing, sensitive-pattern checks and cancellation. The [browser comparison][comparison] starts with three measured rounds in local D1. One is interrupted. The two assessed rounds start with different support. The report warns about the mismatch and shows one unknown observation separately from an observed zero. Print and JSON previews agree on denominators and exclusions. The five-page Chromium PDF shows the warning and counts and omits the original fragments. The [Worker tests][worker] cover upgrading an older database, restoring across a changed topic collection, retaining grouped ideas and paper observations, and invalidating consented timing measurements. Two devices competing for an unseen prompt can hold only one claim. Cancelling before display leaves no resumable round. See the [storage notes](storage.md) for the interruption case.

The [harbour](harbour.png) was captured before setup with no family record. For T22, the [Worker test][worker] verifies one First Landing milestone with both the flag and the garden seed after a retried save. The [family scenario][family] checks the first badge and opens the Idea Garden after choosing a flag. The [keyboard scenario][secondary] defers the choice. Session observations distinguish starting another visit from resuming. A parent records whether continuation was voluntary.

The [child language review](copy.md) checks wording on rendered screens, with unconfirmed ideas kept in memory. The [in-game sheets](../src/parent/Prompts.tsx) match all 300 IDs and versions in the [worksheet test](../src/content/review.test.ts). Navigating into the reserved collection leaves approval unchanged. A [printable review worksheet](prompts.md#print-a-private-checklist) covers the full bank in 30 sets of ten and records no decisions. The [speech tests](../src/speech.test.ts) cover cancelled checks and missing local functionality. The browser test uses a simulated local engine, checks the device setting and verifies that the page makes no audio uploads.

The cloud table distinguishes the local suite, the private deployment and the remaining device checks. Separately, an adult confirmed reviewing and approving all 300 built-in topics in Parent Mode for [#15](https://github.com/5he11/isle-think-of-something/issues/15). New profiles still start with the bank disabled. The automated suite excludes real Access renewal, physical devices, human usability checks and production workloads.

### Restoring Parent Mode from browser history

The browser can keep a page in memory and restore it with Back without requesting a new copy from the server. In a local Chromium 156 reproduction, a prepared backup could still be downloaded after the test session was revoked while the page was away. The local deadline had not yet passed.

The game now locks Parent Mode and clears private previews before the browser freezes the page. It checks again when the browser restores the page. A logout request can finish while the page is frozen. If the network is unavailable, the local lock still applies. The [session checks][session] cover cached departures, restoration, a partially entered PIN and a delayed login. Switching tabs alone keeps the normal deadline.

The [history test][history-cache] enables Chromium's back/forward cache and checks that the browser really restored the original document twice before the deadline. It leaves once from the round list and once from a prepared backup. On each return the PIN field must be empty and the private text and download button must be absent. A new unlock must restore the saved round. The test uses only a disposable account and synthetic words.

The [renewal test][renewal] separately dispatches the restoration event with a failed child save. It checks that the local recovery preview disappears until the next unlock, and that the original tab can retry the save once. The test does not require a physical device or a real Access expiry.

After building, repeat the checks with the commands below. The [browser selection instructions](#reproduce-the-automated-checks) also work for the Chromium history test in Chrome and Edge.

```sh
npm run e2e -- --project=chromium e2e/history.spec.ts
npm run e2e -- e2e/renewal.spec.ts e2e/parent-session.spec.ts e2e/pin.spec.ts e2e/backup.spec.ts e2e/install.spec.ts
```

### Stop, enlarged text and delayed replies

The two connection cases, the enlarged text case and the parent sign-in focus case also passed in Chrome for Testing 159.0.8154.112 and Microsoft Edge 159.0.4402.72 on Linux. These eight additional runs used a disposable Worker on loopback.

The [connection tests][connection] reproduce two cases where Stop scrolled out of reach. The first uses Tab to reach Retry at double text size. The second expands save help and scrolls to the end while the harbour is loading and after the connection fails. Both tap Stop at its screen coordinates without first scrolling it into view. Retrying saves one stopped visit with the original idea.

The [large text test][text-size] checks the harbour, topic choices and idea form at 320 CSS pixels wide with the root font doubled from 17 to 34 pixels. At 320 × 460, 390 × 500 and 720 × 424 it uses Tab and Shift+Tab between the input source, idea and Add idea. It repeats at 568 × 214 with 22-pixel text. The field and button must fit below the sticky controls, receive input at their centre and leave Stop on screen. A separate Chromium check covered 13 screens from the harbour through quiet writing and the stopped screen at five sizes. It reproduced horizontal overflow in the harbour, topics, idea form and clue before the fix. All five sizes then fit on every screen checked.

The [interrupted visit test][secondary] checks the warning about losing unsaved work. Chromium also requests a real tab close while offline, dismisses its native warning and checks the stopped visit is still present. After the retry succeeds the tab closes without a prompt. A browser can suppress close warnings, especially on mobile. Keep the original tab open until the save is confirmed.

The [decoration test][late-choice] holds a reply after the simulated island has saved a leaf. A player stops and reopens the same choices. The late reply cannot close that menu or replace a newer sun on screen.

The [session tests][session] delay a family refresh across a lock and a new unlock. The older request cannot replace the current history or fetch another page with the new credential. Only a refused login marks a PIN invalid. A separate [keyboard scenario][session-focus] checks focus on the renewal link, the Parent Mode heading after a slow first load, and Lock and exit.

After [building](#reproduce-the-automated-checks), run the focused cases with the following commands.

```sh
npm test -- src/decoration-race.test.tsx src/parent/Session.test.tsx
npm run e2e -- connection.spec.ts text-size.spec.ts parent-session.spec.ts secondary.spec.ts
```

### Private export checks

For T47 a separate Chromium 156 run on Linux used the browser clipboard on an isolated Xvfb display. The [backup test][backup] in the regular suite keeps a simulated clipboard so it is safe to run on a shared computer.

To repeat the native check, use a disposable local island and a fresh virtual display. Put a marker on that display's clipboard. Open a synthetic stopped round in Parent Mode, choose **Copy for ChatGPT** and cancel. Reopen the preview. Clear the browser context permissions and grant an empty list on the loopback origin. Check that the browser reports clipboard writing as denied. A read grant alone did not establish denial in the first trial.

Cancelling and a failed copy left the marker unchanged and made no export request. After granting clipboard read and write, retrying copied the exact preview, including accents and quotation marks. The local Worker recorded one clipboard export and no parent-marked submission. There were no off-origin page requests. The virtual display was closed after the test.

A separate LibreOfficeDev 26.8 alpha check imported [the game's CSV output](../src/parent/exports.ts) for nine synthetic rounds. With UTF-8, a comma separator, double quotes and quoted fields treated as text, all 540 cells including the header matched the CSV. The 54 columns retained leading zeros, spaces, line breaks, accents, quotations, nested records and seven protective apostrophes. The first default import timed out. A fresh profile completed the default import. Calc converted date and count fields to dates and numbers, and changed a parent note from `000123` to `123`. Neither import produced formulas. Both checks ran on Linux with disposable profiles. Other spreadsheet applications need their own checks.

To repeat the explicit import with a synthetic file in a disposable environment, use the following command. Compare the workbook values with the parsed CSV fields and inspect the sheet for formulas.

```sh
soffice --headless --infilter='CSV:44,34,76,1,,0,true,false' --convert-to xlsx isle-records.csv
```

### Observations, private previews and sign-in

The [paper and round scenarios][observation-flow] lose a successful response, interrupt the next history read and delay a round write. They check the saved record after each step. Retrying the same paper form leaves one observation. Entering identical answers on a new form adds a second attempt. A confirmed write followed by **Refresh history** sends no second write. The submitted fields stay locked while awaiting confirmation. [Worker checks][worker] cover simultaneous retries, conflicting data, old backups and duplicate IDs.

[Recorded counts](../src/parent/RecordedCounts.test.tsx) cannot fall below help already recorded during play. A child idea confirms an attempted transfer topic. The controls explain those constraints before saving. [Preview tests](../src/parent/Preview.test.tsx) replace flagged text with different text of the same length and check that the warning needs fresh approval. Preparing a new backup hides the previous download even if preparation fails.

The [sign-in tests](../src/api.test.ts) and [browser scenarios][renewal] distinguish a family sign-in page returned with HTTP 403 from a Worker refusal in JSON. The family challenge offers renewal without marking the parent credential invalid. Both types of refusal close an open private view.

A separate WebKit trial on Linux repeated 12 quick field fills and 12 tap-and-type entries after familiarity selection. All 24 retained their text. The [rapid touch test][touch] delays a checkpoint reply, taps the field immediately, enters a synthetic idea and checks focus and exact wording after the reply. The draft remains unconfirmed until the player adds it. Stopping then saves one copy. The earlier missed fill did not recur. Its cause remains unconfirmed.

### Parent keyboard and count checks

In the [Parent Mode browser test][parent-access] a parent opens a round, groups two ideas, checks the accessible descriptions and undoes the group. Keyboard focus follows the heading, grouping controls, confirmation and original history entry. [Component checks][parent] cover exact duplicates, multiple groups and deletion. A deleted entry returns focus to the history heading.

Negative and fractional observations block the save and move focus to the field, including inside collapsed paper details. The test checks that no request was sent, corrects the entry and reads back an observed zero separately from an unobserved value. It also checks the required support threshold from 2 to 20 and standalone paper observations.

For child play, the [activity tests][child] check all three genre names. The [harbour tests][harbour] use Tab and Enter on all 42 decorations in 14 sets. The [200% zoom test][accessibility] covers the genre chooser, a garden path selected by keyboard and Stop at the flag choices.

### Signed sessions in the compiled Worker

Run `npm run verify:access` after `npm run build`. The [local verification script][compiled] runs the bundled Worker in Miniflare with a new key pair, signed test identities, an in-memory D1 database and no R2. It intercepts all outbound requests. The latest run made 35 requests to the Worker, one local public key lookup and no external requests.

- **C01** checks anonymous refusal on two hostnames, the application audience and the separate parent session. Expiry on the Worker clock denies the manifest and backup. A renewed identity restores child play. The previous parent token remains unusable and a fresh PIN entry restores private access. A different identity cannot use the token.
- **C04** checks asset and API cache headers and private access after logout. This run uses synthetic identities. The Cloudflare sign-in page and physical home-screen launch need separate checks.
- **C05** simulates quota failures at the last statement of a settings write and while recording a fresh PIN attempt. The Worker returns HTTP 503 without granting a new session. A family sign-in alone cannot download the backup. The existing parent session can still read it and the contents match the earlier backup. After the failures are lifted, the retry commits and a new unlock sees the saved edit.

In the [browser quota case][backup] Chromium, Firefox and WebKit receive the two simulated 503 responses. The actual backup request goes to the local Worker. An unlocked parent downloads a file with the saved settings and no failed edit. No write is needed for that download. After locking, a fresh unlock fails with a storage message and an empty PIN field. The next successful unlock shows the saved settings. At that earlier stage the download through deployed Access remained a separate parent check; it was subsequently confirmed and is not a repeat request.

### Saving after an interruption or restore

The first Chromium rerun found a race in the [backup test][backup]. The round review already had no history buttons, so an empty list could satisfy the assertion before deletion finished. The test now waits for the successful deletion response and the removal of the confirmation button. It also checks that the new backup request succeeded before inspecting its contents.

- **C02 and T41.** In [two browser contexts][devices], a tablet tried to rewind a round after a laptop saved a newer observation. The Worker refused the deletion and the family record stayed intact. [Worker tests][worker] also cover an older client without a revision and a concurrent note written between the initial check and the delete transaction.
- **C03 and T06.** The [offline exit tests][secondary] reopen a saved round, interrupt the connection to the checkpoint route and try Stop and Skip. The previous build let the child reopen the same round after either exit. The suite checks that the old checkpoint stays hidden, including after returning from Parent Mode with Stop still pending. Starting another visit sends the exit once and saves the new idea.
- **C05.** Before the fix, restoring a file at revision 2 in a tab that had reached revision 4 sent revision 4 on the next save. The [backup test][backup] checks that the next confirmed idea instead uses the revision in the file. Selecting a different file during validation cancels the old preview. A note saved after validation blocks confirmation and remains in the family record. A parent can validate the backup again, review it and explicitly confirm replacement. The [queue tests][rules] check the original retry ID and order of pending changes.

After building, repeat these checks on loopback with the [test instructions](#reproduce-the-automated-checks).

```sh
npm run e2e -- e2e/backup.spec.ts e2e/devices.spec.ts e2e/secondary.spec.ts --grep 'C03 T06 offline|restoring an older active|C02 tablet and laptop|T41–49'
```

### Chrome and Edge on Linux

Two more Linux browsers ran the same 21 scenarios as the baseline Chromium project. These runs used a local Worker, disposable profiles and synthetic records.

| Browser | Scenarios passed | Accessibility inspections passed | Page width at 200% zoom |
| --- | --- | --- | --- |
| Chrome for Testing 159.0.8154.112 | 21 of 21 | 147 of 147 | 640 CSS pixels |
| Microsoft Edge 159.0.4402.72 | 21 of 21 | 147 of 147 | 636 CSS pixels |

On that build both browsers completed keyboard-only play, mixed-character parent sign-in, consent and interruption checks, installation with a protected manifest and two restores. The accessibility inspections form part of one scenario in each run. The results apply to these Linux builds. See [#36](https://github.com/5he11/isle-think-of-something/issues/36) for the historical target device list and owner-confirmed acceptance limits.

The Parent Mode revision passed four additional checks per browser in Chrome and Edge. These covered 200% zoom, the seven Parent Mode inspections and the two [handoff scenarios][devices] with a separate WebKit touch window. Firefox also passed both handoff scenarios with WebKit. A stale edit and deletion preserved the newer note. The same protection kept an older device from undoing a withdrawal of timing consent or topic approval. All browsers ran on one Linux host.

In the first mixed run Playwright inherited the desktop executable when starting the tablet browser. The fixture now specifies the WebKit executable. In one WebKit and Chrome attempt the Add idea button stayed disabled after an automated field fill. The test now waits for the activity heading to receive focus, taps the field and checks the exact text before submitting. This run did not establish the cause of the missed fill. Fast entry was part of the later owner-accepted scoped physical checklist; no device-specific result was supplied.

## Parent sign-in and installation

The earlier form required digits in the browser before the Worker could see a login request. A mixed passphrase reproduced the native format warning in Chromium, Firefox and WebKit. The Worker had its own digits-only setting check. Both now accept the same single-line value of 6 to 128 characters. The earlier email sign-in and the separate Parent Mode credential serve different purposes.

The [PIN scenario][pin] exercises setup, consent, leaving Parent Mode and reopening it. Its disposable Worker uses a synthetic passphrase with a leading zero, space, capital and punctuation. Changing case or removing a space must be refused. Empty, whitespace-only, short and oversized entries show an explanation without sending a request. The [Worker suite][worker] checks numeric compatibility, significant spaces, the upper boundary, invalid settings and the attempt limit. [Access tests][access] combine a synthetic signed identity with a parent passphrase and check expiry and renewal.

[Cancellation tests][harbour] hold back either the login response or the family data, cancel and reopen the form, then release the delayed response. Neither can open the new form. The [setup scenario][pin] drops a request before it reaches the Worker, then loses the response after D1 commits. The parent can check the result, reauthorise after a simulated expired sign-in and return to the original island. Checking cannot create another profile or consent on the parent's behalf.

The [renewal scenarios][renewal] simulate a refused parent write and a family sign-in challenge with a pending child visit. Chromium and Firefox receive a redirect. WebKit receives a sign-in HTML response because the test driver cannot supply a 302 there. All three also receive HTTP 401 and 403. The tests check that private fields and tools disappear, the PIN field is empty, the saved settings are unchanged and the original tab can retry one stopped visit. They check request origins, typing, API cache headers and browser storage. A separate test makes a previous release’s Parent Mode file unavailable, checks that the pending words can still be reviewed and retries the save before reloading.

The [installation scenario][install] uses a disposable Linux Chromium profile on loopback. It checks the manifest and browser installability, installs the app, chooses a standalone window, launches it, reloads it, verifies the display mode and uninstalls it. The test explicitly requests a window because URL installation can default to a tab. It blocks desktop shortcut integration. A synthetic sign-in cookie is required on the manifest and game requests. Without the credentials attribute on the manifest link, Chromium left out the cookie and failed to load the manifest. A protected home-screen launch on a physical device is a separate check.

The private deployment check verified one Worker-wide email policy restricted to one-time codes, no preview or extra routes, an encrypted Parent Mode secret, the existing database and three migrations. The Worker had no R2 binding, Logpush, tail consumers or configured log destinations. Cloudflare Access maintains its own sign-in audit. Signed-out requests to the page, icon, manifest and both child and adult APIs redirected to the Access login page. A parent confirmed reaching the private setup screen after the update. No sign-in code, address, PIN, token, child record or login screenshot belongs in this repository.

## Accessibility checks in the browser suite

The [Chromium test][accessibility] uses axe-core 4.14.1 with WCAG 2.0, 2.1 and 2.2 A and AA rule tags available to the scanner. Playwright loads the scanner in its test browser. The game ships without it. The test also checks horizontal document overflow and any visible button below 40 CSS pixels in either dimension. The child screens passed all 147 inspections. The [shared scanner](../e2e/layout.ts) also ran on seven [Parent Mode states][parent-access] in each of Chromium, Firefox and WebKit. These covered history, initial and grouped idea counts, a reopened invalid paper entry, successful save, an invalid support threshold and a standalone paper entry. All 21 inspections passed. These inspections run inside the browser scenarios.

For T04, the same test enables passive timing on a synthetic profile and verifies that at least one round recorded a first-idea latency. It checks the visible words, timer roles, names, descriptions and values in Chromium’s accessibility tree for a clock, elapsed time, countdown or deadline. The test excludes the exact invented idea containing “12:30” so a child can still write about a time.

| Flow | States | Inspections |
| --- | --- | ---: |
| Island | Harbour, Explore and Explorer Book at widths of 320, 390, 720 and 1080 CSS pixels | 12 |
| Three activities | Mode, genre or character, topic, familiarity, generation, clue, selection, stretch, paper invitation, quiet writing and reveal or stopped screen at all four widths | 132 |
| Double text size | Harbour, mode selection and the stopped screen at 1080 CSS pixels | 3 |

[Browser keyboard checks][keyboard] and [focus tests][focus] follow the first option on each new page, the description of a topic, Help and its trigger, a clue and the original draft, quiet writing, a deferred flag and harbour panels. A simulated viewport pan checks the sticky exit bar. [Keyboard tests][secondary] use Tab and Enter to reach the controls, enter a fragment, choose it and defer the first flag. They also cover early exits. Run the Chromium inspection alone with `npm run e2e -- accessibility.spec.ts --project=chromium` after building. Automated tests cannot establish WCAG conformance. Further platform-specific announcements and physical input require the checks below if materially changed or still needed; the scoped physical QA was later owner-accepted. See the [safety rule mapping](SAFETY.md#maintaining-these-rules) when changing the activities.

## Zoom, touch and screen readers

The [browser zoom check][accessibility] sets a disposable Chromium profile to 200% page zoom. On a 1× display, a 1280-pixel window gave 640 CSS pixels of page width in Chromium and Chrome and 636 in Edge. An earlier assertion assumed exactly 640. The test now checks the outer width, doubled pixel ratio and available content width before testing the page. In all three activities, it checks horizontal reflow and hit-tests Stop after scrolling to the bottom of the topic, clue, choice and quiet writing screens. It follows the focus back to the draft and activates Stop.

The [touch scenario][touch] uses emulated touch at 768 × 1024, 640 × 320 and 640 × 216. It taps Stop over Help, then checks the reachability of the idea field and Stop with room reserved for a keyboard. Only the confirmed words are saved. The test does not open an operating system keyboard. It checks a visible tick on the selected perspective, including under Chromium forced colours. A second test expands save help after a failed checkpoint, scrolls to the bottom at 640 × 216 and taps Stop in place. The [keyboard test][keyboard] reverses through the harbour panel in short landscape and checks that the sticky navigation leaves the focused controls uncovered.

An isolated Linux desktop test used Orca 48.1, Chromium 156, a virtual display and synthetic local D1 data. With sound disabled, we inspected Orca's generated announcements. Orca initially read the same question twice in a single announcement when Help or a clue received focus. The [updated headings](../src/child/ChildGame.tsx) and [focus tests][focus] address this. We navigated Idea Basket, Story Portal and Change Lab by keyboard. Orca gave each question once within the focused announcement. Under rapid navigation Orca sometimes skipped an intermediate message or repeated the previous one. With time between actions we checked the new question, unchanged draft, Stop and return button. Orca also called some focused headings clickable. They require no action. This test cannot establish actual audio timing, interruptions or usability on a family's device.

### Firefox with larger text and reduced motion

A separate keyboard run on an isolated Linux display used Firefox 162.0.1 at native 200% zoom with a 576 × 318 CSS pixel viewport. Firefox requested reduced motion while the game allowed animation. All 74 focus checks in a forward Idea Basket visit passed. Controls remained visible, Stop remained reachable wherever offered and no animation was active. Help and clues preserved the draft, one visit saved and the player deferred the flag.

A separate attempt to navigate backwards across Firefox's toolbar stalled on this virtual display. The same thing happened on a standalone page with three buttons. The forward run does not establish reverse navigation through browser controls or physical-device usability.

### Listening to Orca on Linux

A second test captured 62 seconds of speech from Orca 48.1 in Chromium 156 using Speech Dispatcher and eSpeak NG on a virtual audio output. We used Tab, Shift+Tab and Enter in Idea Basket with a sample story, opened Help, stopped before adding an idea and returned to the island. We listened to the recording and matched these announcements to the speech events.

| Start in seconds | What we heard |
| --- | --- |
| 4.65 | The story topic and familiarity question |
| 18.20 | Help as a collapsed button |
| 25.37 | “Who is in the story?” once in the focused clue |
| 40.56 | Stop button |
| 44.97 | Stopped heading |
| 47.19 | “Your ideas are saved.” |
| 51.07 | Back to the island button |

Rapid reverse navigation cut short Pause and some screen reader mode announcements. Orca described focused headings as clickable even though they had no action. Wording, order and pace were part of the later owner-accepted scoped checklist; no specific screen-reader/device result is claimed. The recording contained only synthetic test data.

We reproduced “clickable” with a single heading on an otherwise empty React page. A plain HTML heading with the same focus settings had no such announcement. When its container listened for clicks, Chromium exposed the ancestor click action to Orca. React attaches listeners at the root. The game keeps focus on each new heading so the question is announced. No action is required on the heading itself.

To repeat, run the game against disposable local D1, enable a screen reader in a separate test profile and use Tab, Shift+Tab and Enter. Draw a Story topic, open and close Help, select familiarity and use the observer route where offered. Type a short draft, request a clue, move to the next clue and return to the draft. Confirm it, keep all ideas, finish without stretching, select quiet time and Stop. Check the topic and question, announcement of each new clue once, draft text, Stop, saved status and the return button. Never turn on screen-reader logging with personal data or credentials.

## Reproduce the automated checks

Use a clean, disposable checkout with Node.js 24.15 or later in the 24.x series and the committed lockfile. Use synthetic records only. The Playwright suite resets its test profile. Never point it at a live family deployment or use a real PIN.

```sh
npm ci
cp -n .dev.vars.example .dev.vars
npm run check
npm test
npm run build
npm run verify:access
npm run verify:index
npx playwright install --with-deps chromium firefox webkit
npm run e2e
```

The example variables are local fixtures. Playwright overrides the test Worker’s PIN with its own synthetic value. No real secret is needed. Use a fresh checkout if a private `.dev.vars` already exists. Installing browser system dependencies may require administrator access. The [Playwright configuration](../playwright.config.ts) starts a local Worker with the built assets, applies the migrations in an isolated database and uses one worker. Leave port 4216 free. The projects cover a touch tablet in Chromium, desktop Firefox and a narrow touch viewport in WebKit with reduced motion. To run one browser after building, use `npm run e2e -- --project=webkit`.

To run the Chromium project with a specific Linux build of Chrome or Edge, point the [browser helper](../e2e/chromium.ts) to the executable. Use the binary directly because the installation check isolates the home directory and search path. Run one build at a time. This also selects the browser for the separate zoom and installation profiles.

```sh
ISLE_CHROMIUM_EXECUTABLE=/absolute/path/to/browser npm run e2e -- --project=chromium
```

The [two-device tests][devices] run both windows in separate contexts of the selected browser by default. To pair a touch WebKit window with a different desktop browser, set `ISLE_WEBKIT_TABLET=1`. Use the Chromium executable option above to select Chrome or Edge.

```sh
ISLE_WEBKIT_TABLET=1 npm run e2e -- e2e/devices.spec.ts --project=firefox
ISLE_WEBKIT_TABLET=1 ISLE_CHROMIUM_EXECUTABLE=/absolute/path/to/browser npm run e2e -- e2e/devices.spec.ts --project=chromium
```

The [index check](../scripts/verify-index.mjs) lists Vitest and Playwright definitions and checks every T01–T65 and C01–C06 row against the linked files. At least one collected test title must include that exact ID. Missing or duplicate rows and broken file references fail the check. Run `npm run verify:index -- T50 C05` for matching titles, files and line numbers. The list includes parameterised test definitions. It checks traceability only. Run the tests separately for outcomes.

To investigate a specific rule, run a linked file directly, for example `npx vitest run src/adventure/adventure.test.ts`, or filter by a test name with `npm test -- -t T17`. Browser scenario names describe the flow and need not carry a T number. The [safety rules](SAFETY.md), [language review](copy.md), [prompt review](prompts.md) and [storage notes](storage.md) describe the intent and the checks that need a human.

## Original acceptance criteria

| ID | What to verify | Issue | Test files |
| --- | --- | --- | --- |
| T01 | Collect without choosing or ranking | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [ChildGame.test.tsx][child], [family.spec.ts][family] |
| T02 | Only the child’s done action opens selection | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [ChildGame.test.tsx][child], [rules.test.ts][rules] |
| T03 | Surprise me draws only from confirmed child ideas | [#19](https://github.com/5he11/isle-think-of-something/issues/19) | [ChildGame.test.tsx][child] |
| T04 | No timer or deadline appears during play | [#36](https://github.com/5he11/isle-think-of-something/issues/36) | [ChildGame.test.tsx][child], [copy.test.ts][copy], [accessibility.spec.ts][accessibility] |
| T05 | An hour of idle time cannot advance play | [#5](https://github.com/5he11/isle-think-of-something/issues/5) | [rules.test.ts][rules], [ChildGame.test.tsx][child] |
| T06 | Stop takes priority, including during pauses and pending saves | [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [rules.test.ts][rules], [ChildGame.test.tsx][child], [family.spec.ts][family], [Harbour.test.tsx][harbour], [secondary.spec.ts][secondary], [touch.spec.ts][touch], [accessibility.spec.ts][accessibility], [connection.spec.ts][connection], [decoration-race.test.tsx][late-choice] |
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
| T22 | First Landing unlocks one flag and garden seed after a safe first visit | [#13](https://github.com/5he11/isle-think-of-something/issues/13) | [worker.test.ts][worker], [family.spec.ts][family] |
| T23 | The child can defer a decoration | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [Harbour.test.tsx][harbour], [family.spec.ts][family] |
| T24 | Options stay available and can be changed | [#22](https://github.com/5he11/isle-think-of-something/issues/22) | [adventure.test.ts][island], [decoration-race.test.tsx][late-choice] |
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
| T37 | Adult content and strategy reminders remain separate | [#11](https://github.com/5he11/isle-think-of-something/issues/11) | [ChildGame.test.tsx][child], [rules.test.ts][rules], [observations.spec.ts][observation-flow] |
| T38 | Timing is off by default and unrecorded latencies stay missing | [#38](https://github.com/5he11/isle-think-of-something/issues/38) | [rules.test.ts][rules], [ChildGame.test.tsx][child] |
| T39 | Timing cannot change rewards | [#38](https://github.com/5he11/isle-think-of-something/issues/38) | [adventure.test.ts][island] |
| T40 | Unobserved outcomes survive round trips as missing | [#4](https://github.com/5he11/isle-think-of-something/issues/4) | [rules.test.ts][rules], [evidence.test.ts][evidence], [reports.spec.ts][comparison], [parent-access.spec.ts][parent-access], [observations.spec.ts][observation-flow] |
| T41 | Single-round deletion honours the selected island option | [#35](https://github.com/5he11/isle-think-of-something/issues/35) | [worker.test.ts][worker], [backup.spec.ts][backup] |
| T42 | Delete all removes the family profile and linked data | [#35](https://github.com/5he11/isle-think-of-something/issues/35) | [worker.test.ts][worker], [backup.spec.ts][backup] |
| T43 | Restore preserves wording, IDs and saved decorations | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker], [backup.spec.ts][backup] |
| T44 | A repeated restore cannot duplicate rewards | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker], [backup.spec.ts][backup] |
| T45 | The synthetic 1.0.0 backup migrates without losing history | [#34](https://github.com/5he11/isle-think-of-something/issues/34) | [worker.test.ts][worker], [backup.spec.ts][backup] |
| T46 | Copy is available in Parent Mode and child requests for export are rejected | [#27](https://github.com/5he11/isle-think-of-something/issues/27) | [Parent.test.tsx][parent], [worker.test.ts][worker], [backup.spec.ts][backup] |
| T47 | Copy, cancellation, clipboard failure and parent-marked submission differ | [#27](https://github.com/5he11/isle-think-of-something/issues/27) | [Parent.test.tsx][parent], [worker.test.ts][worker], [backup.spec.ts][backup] |
| T48 | Round exports include the full adventure context | [#26](https://github.com/5he11/isle-think-of-something/issues/26) | [evidence.test.ts][evidence], [backup.spec.ts][backup] |
| T49 | The participation caution accompanies portable records | [#26](https://github.com/5he11/isle-think-of-something/issues/26) | [evidence.test.ts][evidence], [Parent.test.tsx][parent], [backup.spec.ts][backup] |
| T50 | Child controls have accessible names and support keyboard interaction | [#36](https://github.com/5he11/isle-think-of-something/issues/36) | [ChildGame.test.tsx][child], [secondary.spec.ts][secondary], [focus.test.tsx][focus], [focus.spec.ts][keyboard], [touch.spec.ts][touch], [accessibility.spec.ts][accessibility], [Harbour.test.tsx][harbour], [parent-access.spec.ts][parent-access], [connection.spec.ts][connection], [text-size.spec.ts][text-size], [parent-session.spec.ts][session-focus] |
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
| T65 | Reward rules versions survive serialisation and export | [#4](https://github.com/5he11/isle-think-of-something/issues/4) | [rules.test.ts][rules], [evidence.test.ts][evidence], [backup.spec.ts][backup] |

[child]: ../src/child/ChildGame.test.tsx
[speech]: ../src/speech.test.ts
[family]: ../e2e/family.spec.ts
[devices]: ../e2e/devices.spec.ts
[touch]: ../e2e/touch.spec.ts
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
[focus]: ../src/child/focus.test.tsx
[pin]: ../e2e/pin.spec.ts
[renewal]: ../e2e/renewal.spec.ts
[install]: ../e2e/install.spec.ts
[keyboard]: ../e2e/focus.spec.ts
[backup]: ../e2e/backup.spec.ts
[comparison]: ../e2e/reports.spec.ts
[parent-access]: ../e2e/parent-access.spec.ts
[observation-flow]: ../e2e/observations.spec.ts
[compiled]: ../scripts/verify-access.mjs

## Cloud scenarios

The [release checklist](https://github.com/5he11/isle-think-of-something/issues/40) defines C01–C06. The issue links below identify the features under test. Run any deployed checks with synthetic data in a private test environment. Preserve the production family record.

| ID | Related issues | Automated evidence | Outstanding checks on real services or devices |
| --- | --- | --- | --- |
| C01 | [#7](https://github.com/5he11/isle-think-of-something/issues/7), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#39](https://github.com/5he11/isle-think-of-something/issues/39) | [Compiled Worker][compiled] and [Access][access] checks cover signed synthetic tokens, expiry, audience and refusal on two hostnames. [Worker][worker] covers the PIN gate, relocking, expiry and child permissions. [Renewal tests][renewal] exercise early rejection and retain the pending visit. [Browser history][history-cache] checks locking on Back before session expiry. | Initial sign-in, allow policy, disabled aliases, signed-out refusal and Back privacy were previously verified. The owner subsequently reported pass for the ordinary-use natural renewal checklist: same island after email sign-in, fresh PIN for Parent Mode. C01 is accepted; no forced expiry, agent-observed timing or repeated check claimed. |
| C02 | [#8](https://github.com/5he11/isle-think-of-something/issues/8), [#9](https://github.com/5he11/isle-think-of-something/issues/9), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#25](https://github.com/5he11/isle-think-of-something/issues/25) | [Worker][worker] races two writes and checks that private notes survive stale submissions. [Family flow][family] moves a saved round to another browser context, adds a note, compares both copies in Parent Mode and checks the recovery file preview before discarding local changes. [Two separate contexts][devices] update the same note. A stale edit or deletion gets HTTP 409 and keeps the draft and the newer note. Each reload requires the parent PIN and recovers the same assessed observation, events, prompt exposures and flag. Child data excludes the notes. The same two contexts verify that an older Settings or Prompts tab cannot undo a withdrawal of timing consent or topic approval. [Cross-generation restore regressions][restored-queue] and the [mixed-engine handoff rehearsal](#additional-mixed-engine-handoff-rehearsal) pass. | C02 accepted by the owner following the adult-operated [combined QA checklist](device-checks.md#a-one-tablet-and-one-laptop--36-and-40-c02). The explicit owner-reported result is not an independently observed device/OS/browser-specific run. QA has been disposed of; no family record was changed. |
| C03 | [#9](https://github.com/5he11/isle-think-of-something/issues/9), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#12](https://github.com/5he11/isle-think-of-something/issues/12) | [Queue][rules] retries stable IDs in order. [Worker][worker] deduplicates a repeated Stop. [Family flow][family] interrupts a save after Help and checks Stop, failure wording and retry. [Offline recovery][secondary] combines a simulated expired sign-in and quota response with browser offline mode. Reconnecting saves the exact words and Stop once without leaving the stopped screen. A pending Stop or Skip cannot reopen a resumed visit in the same tab. | C03 accepted. Scoped physical Stop reachability under #36 was subsequently owner-accepted; do not repeat accepted retry/queue or device checks unnecessarily. Closing before confirmation can lose pending work. |
| C04 | [#3](https://github.com/5he11/isle-think-of-something/issues/3), [#7](https://github.com/5he11/isle-think-of-something/issues/7), [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#39](https://github.com/5he11/isle-think-of-something/issues/39) | [Family flow][family] inspects request origins, checkpoint count while typing, route refresh and private cache headers. It validates the manifest and PNG dimensions and checks for unexpected browser storage, caches or service workers. [Access][access] checks the connection policy. The [compiled Worker][compiled] checks cache headers and logout. [Worker][worker] checks session expiry. [Update recovery][renewal] checks the queue after a previous release’s module disappears. [Browser history][history-cache] checks locking on Back before session expiry. | The [local installation][install], earlier protected-site update, parent home-screen launch and Back privacy were confirmed. Natural Access renewal was subsequently owner-reported passed on the delivered ordinary-use checklist. C04 is accepted. Recheck privacy only for materially affected approved protected releases, without inspecting family records or re-requesting accepted confirmations. |
| C05 | [#10](https://github.com/5he11/isle-think-of-something/issues/10), [#34](https://github.com/5he11/isle-think-of-something/issues/34), [#35](https://github.com/5he11/isle-think-of-something/issues/35), [#44](https://github.com/5he11/isle-think-of-something/issues/44) | [Worker][worker] runs with no R2 binding, simulates D1 quota failure, reads a backup and exercises private R2 using Miniflare. It tests explicit consent, review, restore, expiry, stale previews, interrupted uploads and partial deletion. [Queue][rules] tests retry. The [compiled Worker][compiled] compares the backup before and after a simulated quota failure. [Observation retries][observation-flow] check for duplicate paper records after a lost acknowledgement. [Browser downloads][backup] verify the actual file, invalid input, migration, deletion, repeated restore, stale file review and same-tab resumption with R2 absent. | C05 accepted: parent confirmed the live readable backup. R2 is off in the core deployment; check its separate privacy/retention requirements only if a later owner decision activates it. Do not enable a paid service or repeat the live backup confirmation. |
| C06 | [#14](https://github.com/5he11/isle-think-of-something/issues/14), [#15](https://github.com/5he11/isle-think-of-something/issues/15), [#29](https://github.com/5he11/isle-think-of-something/issues/29), [#31](https://github.com/5he11/isle-think-of-something/issues/31), [#32](https://github.com/5he11/isle-think-of-something/issues/32) | [Topics][topics] verifies counts, pools and unseen IDs. [Worker][worker] preserves exposure. [Evidence][evidence] distinguishes missing and zero and tests the comparison examples. [Parent][parent] checks panel separation. [Comparison][comparison] checks support mismatch, interrupted observations, separate panels, an empty filtered period and agreement between print and JSON. | C06 accepted and the [topic review](prompts.md) is complete. Review the collection again only if it changes. Scoped physical layout/readability under #36 is owner-accepted. |

## Checks that still need people

Use the [device checklist](device-checks.md) to record adult-operated checks only in the verified isolated QA environment and its identifiable synthetic rounds. Production device-test instructions in earlier evidence are superseded, not a request to repeat any accepted live check. Whole-profile, restore, rewind, induced outage and quota/concurrency exercises remain isolated synthetic-only tests. The owner accepted scoped physical accessibility and pacing (#36/T50) and two-device conflict/handoff (C02). The owner subsequently passed the separate ordinary-use natural Access renewal checklist, completing #40. Only conditional actual local speech/privacy (#45) remains open; iPad capability testing is complete but does not prove a recognizer or privacy. Do not repeat earlier parent-confirmed backup, home-screen installation or Back privacy. The optional/manual audits below describe what to re-check when relevant behavior or supported devices materially change; they do not reopen accepted implementation issues by themselves.

- **T04, T06, T50, T51 and T54.** Test all three activities and the island with keyboard only, touch and a screen reader. Inspect visible focus, spoken names, reading order, contrast, target size, 200% zoom, portrait and landscape. Try Stop while the on-screen keyboard is open, a clue is visible, a save is pending, paper mode is quiet and a decoration is offered. Repeat with reduced motion enabled in the app and in the operating system. The applicable adult checklist has been accepted (no specific platform matrix supplied); use the historical device list in [#36](https://github.com/5he11/isle-think-of-something/issues/36) only for a materially new or unverified device need, not to repeat accepted scope.
- **T07, T18, T33, T55, T56 and T61.** Read the actual combinations of prompt, clue, accessible label, dynamic feedback and save state aloud. Check failed saves, hidden rewards and all exits. The automated scans use a fixed vocabulary. They cannot assess tone, implied pressure, near duplicates or suitability for a particular child.
- **T41–T49 and T65 (regression if affected).** In a disposable profile, exercise relevant deletion/cancellation, repeated restore, exact text/IDs, spreadsheet and clipboard paths only on changed behavior or an otherwise unverified target capability. The reproducible synthetic matrix and earlier accepted protected backup are retained above; do not repeat a live backup or manipulate a family record.
- **T62 and T63.** Review new telemetry or data-flow changes manually. A source scan for prohibited names covers only those names. Parent observations about voluntary play and pressure are separate from learning evidence. Adventure progression records participation and exploration, not writing skill or mastery.

Record the revision, commands, browser and device versions, observed results and any open exceptions. Link the relevant evidence in each implementation issue before closing it. Keep personal records, credentials, Access identities and screenshots containing family details out of public reports.

## Optional speech on a device

[Local engine tests][speech] and [activity tests][child] cover a missing or downloadable pack, rejected checks, failure to honour local processing, denied permission, startup failure, cancellation and late results. Silence, no match and empty or interim-only results offer an explicit retry. Typing and Parent Scribe remain available. An offline availability check with recognition startup blocked found British English downloadable in Chromium, unavailable in Firefox and no compatible recogniser in WebKit. That initial availability check used no microphone or installed pack.

Chrome and Edge expose a [recognition quality setting](https://webaudio.github.io/web-speech-api/#speech-recognition-quality-values). They default to short commands. The [game](../src/child/speech.ts) requests local dictation first for free-form ideas. If that model is absent, the game checks local support for short phrases separately. It sets the same quality for capture, checks local processing again and never installs a model. Engines without separate quality controls still need an installed local pack and a local-only session. Cancelling either check prevents a late start.

The updated game also ran against fresh profiles on Linux with the native availability API. The test blocked recognition startup and recorded any attempt. Neither browser queried a model before keyboard activation. Both checked local `en-GB` dictation, then short commands. Chrome for Testing 159 reported dictation unavailable and commands downloadable. Edge 159 reported both unavailable. Both returned focus to the editable Idea field and saved typed and parent-scribed ideas correctly. The test observed no recognition start, microphone request, installation or external page request.

The [speech hook][speech] and [activity][child] tests check that hiding a tab cancels a pending check synchronously. A late result cannot enter the draft while the tab is hidden. Pausing while reviewing a draft keeps the wording and the correction choice. In all five Linux browsers the updated [browser scenario][secondary] starts and cancels listening by keyboard, checks focus on retry and returns focus to the draft after a simulated result. It reloads after correction and checks the child response and the saved parent record. The activity tests also check that a late result leaves focus on Stop or Help if the child moved there. [Worker tests][worker] cover additional speech after resume, immutable previous entries and backup summaries with mixed input.

A separate Linux Chromium 156 test ran the built game against a disposable local Worker. The test fixture loaded a language pack in a temporary profile outside the game. It used an isolated PulseAudio virtual input with a synthetic phrase and no physical microphone. The browser context was offline during recognition, with external hostname resolution blocked. The game requested `en-GB` and `processLocally: true`. Chromium reported availability, but its speech service identified the pack as `en-US` and reported server recognition disabled.

With permission denied, both typing and Parent Scribe worked and saved their respective input methods after reconnection. Cancelling during capture ended the audio session. A second attempt produced speech start and end events but no transcript. The game offered retry, left the idea box empty and saved no fragment after Stop. The page made only same-origin requests and sent JSON. This additional check verified the fallback. Successful recognition, correction with real speech and platform-level retention remain unverified.

In a separate browser check outside the game, a locally generated British English voice read an invented sentence into a virtual input. Chromium 156 and Chrome for Testing 159 both detected speech offline with server recognition disabled. Neither returned words. Chrome reported local command recognition available for `en-GB`, with dictation and conversation unavailable. The pack identified itself as `en-US`. Chrome 159 [matches the language](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.112/components/soda/constants.cc#240) against [the available packs](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.112/components/soda/constants.h#104). Requesting British English cannot guarantee a regional match. These checks used temporary profiles and no physical microphone.

A follow-up in Chromium 156 supplied the same synthetic passage through file-backed capture and an isolated virtual audio device. The test added over four seconds of leading silence to allow calibration. A separate Web Audio measurement of the virtual input matched the timing of the source speech. The local engine indicated speech start and end without returning a hypothesis. We removed the temporary profile and synthetic recordings. This confirms audio reached the test browser. It leaves recognition and platform privacy on family devices unverified.

Two further offline tests in Chrome for Testing 159.0.8154.112 used generated Web Audio tracks and blocked the microphone. Chromium 156 provisioned a disposable language pack after the Chrome installer timed out. The British English request selected US English again. With the `SodaXnnpackDelegate` browser flag off and on, Chrome detected speech but returned no transcript. The browser reported server recognition disabled in both runs. Diagnostics could not confirm whether the delegate actually ran. The test profiles and audio were removed.

A compatibility check with Chrome for Testing 144.0.7559.133 used a newly provisioned disposable profile and the older local API without a recognition quality option. It reported local support for the British English request, loaded the US English pack 5075 and reported server recognition disabled. With the page offline and the microphone blocked, a 16 kHz synthetic Web Audio track produced speech start and end events but no transcript. This isolated browser check found the same limitation as the newer builds. The temporary audio, browser and profiles were removed.

On 28 December, the owner explicitly requested pursuit of optional local speech. The cloud computer no longer had its Chromium executable; the newer pinned Chrome for Testing 161 download was denied by the supported network route (HTTP 403) even with configured TLS trust. No new engine, speech result, browser language model, or external speech request was exercised in that attempt. The prior 144/156/159 tests already established delivered synthetic audio without a transcript, so repeatedly running the same controls would not establish this criterion.

The [standalone adult capability probe](../scripts/speech-capability-probe.html) enables a small local-file or secure loopback preflight without a provider deployment, family island or login. It requires the browser's explicit local-only API, an installed model with the game's `en-GB` quality selection, adult offline confirmation and browser offline status before starting capture; no cloud fallback or saved transcript. Model installation is a separate deliberate browser action while connected, not part of the game. Its 42 isolated fixture tests check the top-level/local-only and offline gates (including remote file authorities and UNC-form paths), explicit model request, 10-second capability query and 20-second full capture deadlines, cancellation/late native callbacks, accessible transient text clearing/withdrawal, the freshly selected offline mode including legacy engines without quality settings, and the difference between final words and recognition of the intended invented phrase. After independent review, a monotonic elapsed-time fence checks every native availability await, immediately before start and at native events/final acceptance independently of scheduled timer delivery; controlled clock advancement with an overdue timer rejects late starts and results. Prior online model wording is cleared for a new attempt or a pre-start refusal. Timer-driven abort remains best-effort under browser scheduling; these fixtures do not prove physical microphone shutdown. The complete local suite passed 255 tests, TypeScript, build and the 71 original/cloud test mappings (the mapping step does not execute tests). The 27 compiled client/Worker JavaScript and asset files match the previously reviewed runtime byte-for-byte, with no standalone probe in the build. The exact saved file also ran in Firefox 162.0.1 on Dot Cloud Linux in offline context: secure top-level file origin, no supported installed local model, listen disabled, empty transcript, separately refused a framed copy, no page errors and zero non-file page requests. This is real browser fallback, not recognition. WebKit startup was refused for missing host libraries; no WebKit result is claimed. These are safety/wiring tests only; successful device recognition, actual app provenance/Stop/correction and platform retention still require separate evidence. A positive device preflight can justify seeking a separately authorized isolated app test; it is not itself #45 acceptance. Chromium source documents origin-specific privacy masking of model availability and transient file-document preparation; do not infer app-origin availability from a separate saved-file result, or relax the game's no-install/never-cloud policy. Keep the probe tab open through its download and offline recognition.

The owner subsequently identified iPad as the real game device and requested a direct webpage. The [iPad feasibility and platform evidence](ipad-speech-feasibility.md) separates the capability-only public check (no microphone or model) from the saved-file desktop check. The owner actually reported Safari on iPadOS 27.2.1: required explicit local-only speech controls missing, audio input/AudioWorklet present, synthetic offline single-thread Worker/WASM pass and SIMD validated, no microphone/recognition/model used. This confirms the device feasibility result, not #45 recognition or retention. The direct test page was subsequently removed with explicit owner authorization; do not repeat it or use desktop recognition as iPad evidence. A separate offline speech-to-text lab remains a potential independently reviewed limited policy decision.

[Issue #45](https://github.com/5he11/isle-think-of-something/issues/45) needs an adult test with invented words on a device that supports local recognition for an `en-GB` request. The [simulated browser test][secondary] inspects the page's requests. It cannot establish what a browser's speech service does on real hardware. The later owner-confirmed general QA result did not specifically report whether this conditional speech branch was supported or tested, any actual transcript/correction, active capture result or corroborated platform retention; do not turn it into an ASR pass. Typing and Parent Scribe remain the safe routes.

If evidence of supported installed local speech becomes available and a new isolated test is specifically authorised, follow [the optional local-speech checklist](device-checks.md#c-optional-local-speech--45) and its [private QA boundary](private-qa-plan.md#separate-private-qa-selected-by-the-owner). It requires separate active-capture Cancel and Stop, actual offline recognition, unchanged/edited/parent-corrected confirmed text, fallback, the exact marked round only and corroborated platform privacy. Keep whole-profile backup, network and storage inspection in disposable local fixtures only; do not repeat them on the family site. Practice progression must occur only on the isolated synthetic island; if verified free private QA or local recognition/retention cannot be corroborated, leave the relevant criterion untested. Record only the device, system, browser, local language availability and result, without recordings, credentials or private data.

[connection]: ../e2e/connection.spec.ts
[late-choice]: ../src/decoration-race.test.tsx
[text-size]: ../e2e/text-size.spec.ts
[session]: ../src/parent/Session.test.tsx
[session-focus]: ../e2e/parent-session.spec.ts
[history-cache]: ../e2e/history.spec.ts
[restored-queue]: ../e2e/restored-queue.spec.ts
