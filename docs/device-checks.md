# Family-device acceptance checklist

Use the [private QA plan](private-qa-plan.md) to establish a safe test island first. An incognito window or a second browser at the existing family address still writes to the real family's D1. Never use it for invented visits, deletes, conflicting edits or restores.

Only an adult needs to perform these checks; do not record a child's voice or ask a child to test. Report device type, OS, browser/version, tested revision and pass/fail/untested for each row. A result on one device is not coverage of every device. Keep the actual family address, PIN, login code, records, backups, screenshots and recordings private.

## Already confirmed; do not repeat

The parent previously confirmed [live sign-in and installation](acceptance.md#parent-sign-in-and-installation) on the earlier protected release:

- [x] **C05 private backup** — Download of a readable family backup.
- [x] **C04 home-screen launch** — Installation and opening from the home-screen icon.
- [x] **C01/C04 Back privacy** — Returning through browser history required Parent Mode to be unlocked again.

The [merged restore and accessibility work](acceptance.md#merged-restore-and-accessibility-source) adds local automated evidence, not a new deployment. C03 retry and C06 topic/evaluation checks are also accepted; do not repeat them merely because other checks remain. Verify the relevant release delta separately if a new protected deployment is approved.

## One combined physical-device session

Start with one touch tablet (or phone) and one laptop/desktop using **the same disposable synthetic test island**. The exact supported-device list is in [#36](https://github.com/5he11/isle-think-of-something/issues/36): recent Chrome, Edge, Safari and Firefox as appropriate on Windows, macOS, Chromebook, iPad and Android, plus narrow phone sizes. Reuse the same checklist for additional available devices; mark unavailable devices untested. No emulation is evidence that a real on-screen keyboard, screen reader or native speech service works.

### A. Touch, keyboard and screen reader · #36 / T50

1. On the tablet, try **Idea Basket → Story → Draw a topic**. Enter the invented draft `A paper lighthouse floats past a blue pebble.` Open a clue or Help without submitting. Return to the draft and confirm it is unchanged. Rotate portrait/landscape with the keyboard open; tap Stop without having to scroll to find it. Check that the stopped screen stays put.
2. Try the other two modes (**Story Portal** and **Change Lab**) with invented words, including an observer or character where offered. Check Help/Skip where applicable, Stop during a clue or quiet writing, and Stop when a decoration is offered. Complete one visit. Inspect labels, text/contrast, targets and calm wording. Try reduced motion in the app and OS; it must not introduce a timed demand.
3. On the laptop, complete a visit using only Tab, Shift+Tab, Enter and Escape where offered. At 200% zoom or larger OS text, check visible focus, the draft and Add idea are unobscured, and Stop remains reachable. Enable the actual platform screen reader and listen to the topic, clue, choices, save status and Stop. Check whether reading order, spoken names and Parent Mode's unknown-versus-zero counts make sense to the adult. If the platform cannot support an interaction, mark that device untested rather than forcing it.
4. If a save is pending on a **test** device (including an actual brief disconnect), Stop must be reachable and the stopped screen must not reopen on completion. Wait for exact save confirmation before leaving. This device-specific reachability check complements the accepted C03 automated interruption/retry evidence; no need to re-run the original accepted service scenario.

Record the test device, modes completed, keyboard/focus/voice/zoom/rotation/Stop results and any gaps. Human pacing/tone still requires judgment; a green automated accessibility scan does not establish it.

### B. Two physical devices · #40 / C02

1. On the tablet complete a new Story Idea Basket visit with the invented idea `A paper bird on a green sail`. Wait for **Your ideas are saved**. If a flag is offered, choose any one and note it. Open **Parent Mode → Rounds** and the completed visit. Save `QA tablet note: blue pebble` as the Parent observation; keep that round open.
2. On the laptop load the same **test** island. Check its flag/history and that the idea and tablet note match. Open the same round and save `QA laptop note: teal shell`.
3. Without reloading the tablet's older review, try saving `QA stale note: red kite`. Expect the conflict warning (changed on another device), preservation of the tablet draft and no false saved acknowledgement. Reopen the round and verify the laptop note, original idea and island choice survived. Do not delete or restore any actual family record.
4. Lock and exit Parent Mode on both devices. Confirm private observations are not exposed in the child view. Report the two separate device/browser versions, history/flag match, conflict result, preserved draft and surviving note. If either device cannot connect securely, mark untested.

The [mixed-engine browser procedure](private-qa-plan.md#local-rehearsal-and-evidence) covers most of this using two independent browser contexts. It cannot establish physical-device sign-in, touch or handoff behavior.

### C. Optional on-device speech · #45

Use only an adult and invented phrases. The [speech privacy acceptance criteria](acceptance.md#optional-speech-on-a-device) require actual local recognition, not a browser mock. Before opening speech, check the browser/platform really offers an installed local model for the game's British English request. The game must not install a model, offer a cloud fallback or ask for microphone access before the adult selects speech. If unsupported or the local-only status is uncertain, leave speech unavailable and use typing/Parent Scribe.

1. With microphone permission denied on the **test** origin, verify a typed idea and Parent Scribe still work. If local speech is available, explicitly allow the microphone only for this test origin. Open a fresh topic while online, then turn off internet connectivity (keep the loaded tab open).
2. Select **Speak on this device** and say `A paper crown rests beside a moon.` If the microphone starts, cancel it; try again and Stop **before confirming**. The microphone indicator must end, no unconfirmed fragment may be counted, and after reconnection the saved round must not contain it. Check permission-denial/cancel/Stop and fallback separately.
3. In another loaded topic, disconnect again. Select speech and say `Blue shells beside a green kite.` The device must return an actual transcript while offline. Confirm unchanged only if the words are what the adult intended. Use two more invented phrases in the same round: `A paper boat sails past a stone.` for a child-attributed edit (the adult is role-playing both input routes), and `Three green shells sit beside a red kite.` for an explicitly parent-marked correction. Correct a misheard word if present, or deliberately change one invented word as a controlled correction test and record that it was controlled, not a spontaneous recognition error. Mark **A parent corrected these words** for the latter; another edit must clear that marker until explicitly checked again. Use **Confirm spoken words** only for the intended final synthetic wording. Add a typed idea too. Reconnect, save, and wait for confirmation.
4. In the disposable Parent Mode record, verify raw recognition text, explicit parent transcription correction (only when marked), and confirmed child wording are distinct; only confirmed wording contributes to child-only counts and choice. The mixed round should record its input methods correctly. Confirm the mic indicator stops and review the platform's local processing/privacy controls. Check the test origin's requests, stores and backup for no audio and no unintended transmission, including after reconnection; page-only inspection does not prove browser/OS service retention. Do not claim platform privacy if local-only recognition or retention cannot be corroborated. Revoke the **test origin's** mic permission after the test.

Report local availability, actual offline transcript success, controlled versus spontaneous misrecognition/correction, cancellation, confirmation, fallback and privacy status. No recordings or raw personal text are needed. If a supported device cannot return words offline, or platform audio privacy remains unknown, leave this optional issue unaccepted. Never enable cloud speech recognition to make the check pass.

## Natural Access renewal · #40 / C01 and C04 (separate)

The live 24-hour family Access renewal check was deferred until natural expiry. Do not shorten the existing session, revoke it, change its Access policy or repeat accepted backup/installation/Back checks.

When it naturally expires during normal family use, the parent privately reopens the installed game and renews the email sign-in. If an actual visit is already open, leave the tab open, use the separate family sign-in link and retry any legitimately pending work in the original tab; do not create a synthetic record on the family island. Check the same island appears and Parent Mode still needs a fresh PIN; report only pass/fail/untested. No credentials, data or screenshots need to be shared. A naturally expired **test-island** Access session is useful parallel evidence but cannot be substituted for this deferred live observation without a deliberate acceptance decision. Loopback/local synthetic sessions cannot prove it at all.

## Result record

Copy this compact format for each device or pair (use a private message to report failures). Record only observations, no private identifying material.

| Check | Device/OS/browser/version | Tested source or deployment revision | Passed / Failed / Untested and what happened |
| --- | --- | --- | --- |
| #36 physical accessibility, touch, keyboard, screen reader and Stop | | | |
| #40 C02 two-device handoff/conflict | | | |
| #45 optional real-local speech/correction/privacy | | | |
| #40 C01/C04 natural family Access renewal | | | |

Do not close #36, #40 or #45 because of a synthetic pass. Keep unavailable-device gaps and any separately authorized acceptance-scope changes explicit. See the [current evidence](acceptance.md) and [roadmap](https://github.com/5he11/isle-think-of-something/issues/1).
