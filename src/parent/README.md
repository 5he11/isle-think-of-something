# Parent review

After private setup, use **Prompts** to read all three sets of topics in 30 numbered sheets. The sheet numbers match the [printable checklist](../../docs/prompts.md#print-a-private-checklist). Keep the reserved set away from the child. Approve the bank only after checking age, wording, emotional safety and near duplicates. To use a smaller collection, leave the built-in bank off and add reviewed family topics.

**Rounds** opens the saved record on any authorised device. A note and a transcription correction sit alongside the exact original words. Save edits before changing tabs. After saving, the keyboard focus moves to the confirmation. **All rounds** returns to the reviewed entry when it is available. For adult suggestions and reminders, leave unknown values blank and use zero only if observed. Record a child's own words typed by a scribe separately from ideas supplied by an adult.

When the game already recorded help, the count shows the minimum. Include extra help in the total. A child idea on a fresh topic confirms an attempt, so the answer stays at **Yes**. A blank count means unknown where no help was recorded.

**Saving observations** temporarily locks the submitted fields. If the save succeeded but the list did not update, choose **Refresh history**. That button only reloads saved records. If a paper save is unconfirmed, keep the form open and retry with the same values. After a successful save, filling out the empty form starts a separate attempt, even if the topic and date match. If the tab closed, check the saved list before entering the attempt again.

Before deleting a round or restoring a file, check that saves have finished on the family’s devices. If a newer round edit blocks a deletion, reopen the saved round to review the change. If a save arrives during a file restore preview, check the current records before using **Validate and review** again. Selecting a different file requires a new review.

**Review similar ideas** starts with a comparison that ignores differences in case, surrounding spaces and repeated whitespace. Punctuation still matters. Grouping uses the original child idea IDs. Exact matches move together. The selection count shows how many distinct ideas are selected. Group at least two. To change a group, choose **Ungroup and edit** and its number. Keyboard focus returns to the first restored idea. The initial distinct count and all original entries remain available.

**Writing on paper** within a round links an observation to a saved topic. **Paper** is for an unseen task with no game plan. Use whole numbers of zero or more for observed counts. If a count needs correcting, saving opens the relevant panel and moves to that field. Standalone paper records use the date range only because they have no game mode or support setting.

## Optional spoken ideas

Typing and Parent Scribe work without a microphone. **Speak on this device** appears only in the typing route on browsers that offer local recognition controls. Selecting it requests British English. The browser chooses the installed English pack and may use a different regional accent. Where supported, the game checks local dictation first, then local recognition for short phrases. It never asks for a download or switches to online recognition. If recognition is unavailable or permission is denied, continue typing or choose Parent Scribe.

Moving to another tab, pausing, skipping or stopping cancels listening. A pause keeps words already on screen for review. Read back the words before choosing **Confirm spoken words**. A child can edit them. If a parent corrects a misheard word, select **A parent corrected these words** after the final edit. Further edits clear the tick. **Clear these words** discards the draft. A parent adding an idea of their own should use **Grown-up’s idea** instead.

After confirmation the record includes the recogniser's original text, any marked parent correction and the exact confirmed words. Only the confirmed words count as a child idea and can appear in **Surprise me**. These text records are included in cloud saves and private backups. The game stores no audio; that is not evidence of the OS/browser speech service’s retention. Actual local recognition/privacy remains unverified until the optional [on-device check](../../docs/acceptance.md#optional-speech-on-a-device) is corroborated on a supporting device with invented adult words in isolated QA. Until then, use typing or Parent Scribe, never cloud recognition.

## Reading evidence

Use **Learning Process** to filter similar starting conditions. Measured, training and transfer records have separate sections. The main sample requires a completed, assessed observation without an interruption or invalidation. For starts, a round with no requested clue uses the number of child ideas collected. An automatically displayed strategy question is part of starting support. Fresh-topic attempts and paper observations are reported separately so incomplete evidence can stay unknown.

**Settings** shows the current support and rationale for each activity. Version 1.0.0 starts with a full question. Three consecutive observed starts before a requested clue with zero recorded adult content suggestions can reduce support by one step. Two early clue requests across successive observations or repeated topic access difficulties can add support. Distressed and transfer observations are excluded. The Worker recalculates these recommendations in saved order. Parent overrides take priority. The child can always ask for a clue.

**Adventure Engagement** shows rounds grouped by the reward setting. A random session ID groups rounds in an open tab until Stop, a reload or leaving Parent Mode. No device ID or session length is collected. An island open means an island panel was opened before a topic in that session. A new start requires a return to the harbour, Start a visit and a fresh topic. Resuming, changing previews or reloading alone cannot count. Exits after a reveal include the choice screen itself and the next round. The counts cover confirmed records in the filter. A disconnected exit or a visit with no topic may leave no record. Add explicit observations for voluntary continuation, comfortable stops, interruptions or pressure. The app cannot infer a child's intention or feelings. These counts describe rounds and cannot establish the effect of the island on learning.

**Reports** applies the same filters to a baseline and comparison period. Match familiarity, visible support and adult assistance before comparing. Widen dates when there are too few observations. Print previews exclude original prompts and fragments unless selected. Downloaded and clipboard reports include the full selected records. A spreadsheet-safe CSV protects formula-like cells by adding an apostrophe. JSON preserves the exact source. When opening a CSV, choose UTF-8 and a comma separator, then import quoted fields as text. In the [Calc check](../../docs/acceptance.md#private-export-checks), the default import changed the observation `000123` to `123`.

If the report flags different starting conditions, choose a single round type, genre, activity and starting support that appear in both periods. A level of 0 means the topic alone and 3 means a full question. Interrupted or unassessed rounds cannot establish a match. If the warning disappears, still check how familiar the topics were and whether a grown-up supplied ideas.

## Comparing an interrupted save

If another device has newer work, leave the original tab open. After unlocking Parent Mode, expand the topic under **Unsaved changes on this device**. Compare the exact fragments, stages and sources. The two expandable records below the comparison contain the other details. A missing saved round can mean a new visit has yet to reach the server or a previously saved round was deleted.

Use **Review local copy** to check and download unconfirmed records privately before discarding anything. This file cannot be imported as a family backup. If the connection alone was interrupted, use **Retry save**. For genuinely different versions, keep the separate file and use the confirmation box only when ready to discard **all** pending changes in this tab.

## Private copies

If you see **Storage limit reached**, keep the original tab open. An open Parent Mode session can still download the last saved records if the database can read them. Keep a private copy of unsaved edits before changing screens. Use **Family data → Prepare backup → Download**. The backup excludes failed saves. A fresh unlock needs database writes, even with the correct PIN. If it fails with a storage message, wait for capacity to return before trying again.

Check every preview carefully. Preparing a replacement backup closes the old preview. If the new output triggers a warning, review it again before downloading or copying. The local pattern scan can miss names and identifying details. Copying a report puts it on the device clipboard. Only the parent can mark a submission. The game never submits records to an AI service. Use **Family data** for a full backup or a validated restore. A report is not a restorable backup.

Run `npm test -- src/parent` for synthetic domain and component checks, including T17, T46–49, T62–63 and T65. The full browser suite exercises the protected gate and review on another device.
