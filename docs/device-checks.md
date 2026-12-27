# Family-device acceptance checklist

The owner chose to do the remaining real-device checks on the existing protected family site rather than create a new QA deployment. Use this short adult-only script **only when the relevant independently reviewed application revision has been verified on the protected site**. A source merge, or a successful check on a previous deployment, does not establish that revision. See [the QA and release boundary](private-qa-plan.md).

## Before testing (adult only)

- Wait until the child has no unfinished visit or pending save on **any** device. Do not resume or close the child's work. If the harbour offers an unidentified unfinished visit or the save state is uncertain, stop.
- Use ordinary **Practice** topics only; never **New Adventure** or **Just questions**. Choose a previously used Practice topic if readily recognised, without searching the family's history. Use an unmistakable invented marker such as `QA adult test 2712` in each test idea or note. Do not enter personal details, alter parent settings, assess a real child, equip a decoration or use real learning records.
- A test visit on PROD is **not** isolated data. It can leave a seen-topic ID, a visit/adventure-history marker and a deletion tombstone even after its words and notes are removed. Keep the number of test visits small; if that limited residual effect is unacceptable, stop instead of testing on PROD. No whole-profile backup/restore, rewind, deletion, forced session expiry or real-record changes are part of this test.
- The adult alone uses the browser and Parent Mode privately. Nobody needs access to the family's address, PIN, login codes, real records, screenshots, backup files or audio recordings. Report only the result, device/OS/browser/version and any control that failed.

## Already confirmed; do not repeat

The parent previously confirmed [live sign-in and installation](acceptance.md#parent-sign-in-and-installation) on the earlier protected release:

- [x] **C05 private backup** — Download of a readable family backup.
- [x] **C04 home-screen launch** — Installation and opening from the home-screen icon.
- [x] **C01/C04 Back privacy** — Returning through browser history required Parent Mode to be unlocked again.

C03 interruption/retry and C06 topic/evaluation checks are also accepted. The [merged restore and accessibility work](acceptance.md#merged-restore-and-accessibility-source) adds local automated evidence. Do not repeat the above merely because other criteria remain open.

## A. One tablet and one laptop · #36 and #40 C02

1. On the tablet/phone, start **Practice → Idea Basket → Story** (choose the mode and Practice set in the mode menu). Choose an ordinary topic. Type `QA adult test 2712 — paper lantern and blue pebble`. Before submitting, open Help or a clue, return to the draft, and rotate portrait/landscape while the on-screen keyboard is open. **Expected:** draft unchanged; focus/labels readable and Stop tappable without hunting beneath the keyboard.
2. Submit the idea, use Stop, and wait for **Your ideas are saved**. **Expected:** the stopped screen stays put and the QA idea is saved once. This does not repeat the accepted service-outage scenario; do not deliberately create a failed save on a real visit.
3. On the tablet privately open **Parent Mode → Rounds** and identify only the round containing that exact invented QA marker. If not unmistakable, stop; never open/edit another round to find a substitute. Leave **I assessed this observation** off and, if available, select **Exclude invalid measurement** on this test round. Save the parent observation `QA adult test 2712 — tablet note`, and keep that review open.
4. On the laptop use the same protected site. Verify the same island and that exact QA round/idea/note. In its private review, save `QA adult test 2712 — laptop note`. Return to the older tablet review and try saving `QA adult test 2712 — stale tablet note` without reloading. **Expected:** conflict warning, preserved tablet draft, no false saved acknowledgement, and the laptop note survives when the adult reopens that exact round. Lock and exit on both.

Report A with both device/browser versions, touch/rotation/Stop result, same QA idea/island, conflict, preserved draft and surviving laptop note. No real family history or note contents are needed.

## B. Physical accessibility and the other modes · #36 T50

On the available laptop/desktop complete a short **Story Portal, Practice** visit by keyboard only (Tab, Shift+Tab, Enter and Escape where offered); use an observer or character if offered and invent `QA adult test 2712 — silver kite`. Try 200% zoom/larger text and the actual OS screen reader. **Expected:** focus visible, spoken topic/clue/choices/save/Stop understandable, draft and Add idea unobscured and Stop reachable. Check quiet writing or selection where offered. Finish without stretching or paper work, choose later if a decoration is offered, and wait for confirmation. Do not equip anything or change the app's persistent settings.

Try a brief **Change Lab, Practice** visit, with invented `QA adult test 2712 — tiny paper boat`, on the touch device. **Expected:** accessible names, readable contrast/targets, calm language, Help/Skip when applicable and reachable Stop, including keyboard or clue states. Stop and wait for confirmation. Use the device's reduced-motion preference if already enabled or temporarily selected by the adult; do not alter family app settings. Mark any unavailable interaction untested.

These initial two devices do not establish every platform listed in [#36](https://github.com/5he11/isle-think-of-something/issues/36). The remaining Windows/macOS/Chromebook/iPad/Android/phone and browser-specific gaps must be reported as untested rather than inferred from simulation. An adult can reuse this short checklist on additional available physical devices without repeating unrelated acceptance.

## C. Optional local speech · #45

Only if a supported device can corroborate an installed **local-only** recogniser. The game checks local availability first; it must not fetch a model itself, switch to cloud speech, or ask for microphone permission without the adult selecting speech. If availability, processing or retention is uncertain, use typing/Parent Scribe and mark this optional criterion untested. Do not record a child's voice.

1. Use a short Practice test with the typed QA marker. With mic permission denied, verify typing and Parent Scribe still work. Allow temporary permission only if the adult explicitly chooses to test a verified local-only engine. After the topic has loaded, disconnect internet and keep that tab open.
2. Select **Speak on this device**, say invented `A paper crown rests beside a moon`, cancel listening and then try Stop before confirmation. **Expected:** the mic indicator ends; unconfirmed words are not counted or saved. Reconnect and confirm the test round's save, never a real round.
3. In another ordinary Practice test with the QA marker, go offline after the topic loads. Say `Blue shells beside a green kite` and confirm unchanged if the actual local transcript is correct. Use `A paper boat sails past a stone` for an adult role-playing a child correction, and `Three green shells sit beside a red kite` for a marked parent transcription correction. Correct real misheard words if they occur, or explicitly label a deliberately changed invented word a controlled correction test. **Expected:** actual offline transcripts, reviewed final wording, the parent correction marker clears if the text is edited again, only confirmed wording counts; original recognition/correction/confirmed wording remain distinct. Add a typed QA idea, reconnect and wait for confirmed save. If recognition fails, the existing fallback is correct; no cloud recogniser or repeated forced attempts.
4. The adult privately checks **only the clearly marked synthetic round** if necessary: confirmed words count; raw/correction/child provenance distinct and mixed input recorded. Check the platform's local-processing/privacy settings and mic indicator after cancellation, Stop and reconnection. No audio should appear in the site's requests/storage; app-level evidence does not prove OS/browser service retention. Do not claim platform privacy or successful local speech without corroboration; remove only temporary microphone permission granted for this test. No audio, screenshots or raw real data need to be sent.

## D. Targeted test-record cleanup

When all QA saves are confirmed, the adult may remove only the exact identifiable QA test rounds (the unique invented marker above), from their private round review. If uncertain about a record, leave it and report the marker, not the record. Before removal, keep the test unassessed/excluded from learning measurement where applicable. Use **Delete this round → Keep island history (recommended)** only for the specifically identified test round if the owner chooses cleanup; it removes synthetic words/notes while deliberately preserving prior island history. Never choose remove-linked-events/rewind, delete all, change settings, open another real round, upload/restore a backup or alter the family's actual history. Minimal seen-topic/opaque deletion markers and synthetic visit events can remain; do not promise a perfectly untouched island. Lock and exit after cleanup, and leave no pending saves.

## E. Natural Access renewal (separate, deferred)

After the existing family Access session naturally expires in ordinary use, the parent privately reopens the installed app and renews the email sign-in. Preserve any legitimate pending visit in its original tab; use the separate sign-in link and retry only that work. **Expected:** same island, Parent Mode still needs a fresh PIN. No forced expiry, configuration change, synthetic live outage or repeated backup, installation or Back check. Report only pass/fail/pending when it happens.

## Short result

- A: tablet and laptop OS/browser versions, touch/Stop and stale conflict pass/fail/untested.
- B: keyboard/zoom/screen-reader/Story Portal/Change Lab pass/fail/untested; list unavailable device types.
- C: optional offline speech actual transcript/correction/cancel/fallback/privacy pass/fail/untested.
- D: synthetic-only cleanup done / deliberately left unassessed / not attempted.
- E: natural Access renewal pass/fail/pending.

Add only a brief control/step description for any failure; do not send the actual private address or records. Record the deployed revision privately. The [acceptance index](acceptance.md) and [roadmap](https://github.com/5he11/isle-think-of-something/issues/1) must distinguish actual passes and untested cases.
