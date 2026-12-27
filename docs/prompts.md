# Reviewing topics before play

The built-in library starts switched off. A parent reviews the wording and decides whether to use the whole set. The app also supports individual family topics, so you can start with a small collection while you consider the rest.

## Where to look

In **Parent Mode → Prompts**, choose a **Review sheet**. Each of the 30 sheets contains ten topics in the same order as the printed checklist. Use **Previous sheet** or **Next sheet**, or select a number to jump to a particular genre and pool. Each line shows its ID and version. Expand a topic to see its tags and other details. Moving between sheets never saves an approval. Keep a private note of the sheet number so you can return to it later.

Review the reserved topics privately, away from the child. If a child has already heard a question outside the game, the app cannot know this and its novelty flag may be misleading.

| Collection | Training | Measured | Reserved for New Adventure | Total |
| --- | ---: | ---: | ---: | ---: |
| [Story](../src/content/prompts.story.json) | 60 | 20 | 20 | 100 |
| [Opinion](../src/content/prompts.opinion.json) | 60 | 20 | 20 | 100 |
| [Description and information](../src/content/prompts.description.json) | 60 | 20 | 20 | 100 |
| All topics | 180 | 60 | 60 | 300 |

Training topics support guided practice. Measured topics use strategy questions. New Adventure draws from the reserved pool and excludes topic IDs previously shown to the profile, including skipped topics and older versions. Enable New Adventure separately in **Settings**. Keep reserved topics out of demonstrations and worked examples.

## Print a private checklist

Open `scripts/prompt-review.local.html` in a browser if you already have the generated file. It works offline. The first page links to 30 numbered sheets, each with ten questions. Sheets 1–10 cover stories, 11–20 opinions and 21–30 descriptions. The final two sheets of each genre contain the reserved questions.

To make a fresh copy, run this command from the project folder using [Node.js](../README.md#run-a-local-game).

```sh
node scripts/review-prompts.mjs
```

The [generator](../scripts/review-prompts.mjs) reads the three built-in packs and prints the local file path. It needs no server, sign-in, network connection or family database. Re-running it replaces the blank HTML file, which Git ignores.

1. Choose **Print** in the browser. Use portrait A4 or US Letter and switch off browser headers and footers. Check the preview before printing a range. With the cover included, sheet 1 starts on page 2.
2. Mark **Ready** or **Revisit** on paper. Each row shows the topic ID, version, exact wording, expected knowledge, starting perspective, tone and tags. Use the notes line to record IDs for another look. Keep marked pages or annotated PDFs private and outside the project.
3. Review all the questions before enabling the full set. The worksheet has no scripts or form submission. It cannot record or apply approval. Use **Parent Mode → Prompts** to save your decision.

## Changes to the review sheets

Version 1.0.1 revises five topics. If you printed the earlier worksheet, replace sheets **17, 20, 24, 28 and 30**. These changes clarify a swimming pool description and a musical clock question, and separate related art, imaginary travel and sea topics across the sets. All five retain their original IDs and pools. An adult confirmed review and approval of this edition in Parent Mode for [#15](https://github.com/5he11/isle-think-of-something/issues/15). That decision applies only to the reviewing profile.

## A practical review

Read each topic aloud. You can work through one genre at a time. Keep a private note of the last ID checked, anything to revisit and your decision. The app stores a single approval for the built-in set.

| Check | What to look for |
| --- | --- |
| Wording | A child aged seven to nine can understand the short British English wording. A few words or a spoken fragment would be enough to begin. |
| Ownership | The child supplies the idea, event, goal, reason or ending. The question leaves several routes open. It avoids ranking, pressure, time limits and requests for a certain number of answers. |
| Emotional safety | No requirement for harm, death, bullying, injury, fear, loss, conflict, danger or personal disclosure. Consider associations that may be upsetting even when the wording sounds neutral. |
| Perspective | A child can use a made-up character or describe what an observer might notice. There is no requirement to recall an experience or pretend it happened to them. |
| Genre | A story leaves room for a harmless change. An opinion allows different views without forcing criticism. A description allows the child to ask for information first. |
| Metadata | The genre, compatible activities, starting perspective, age band, emotional tone, knowledge needed, author, tags and pool match the text. Check the tags a child might see as carefully as the question. |
| Variety | Compare nearby topics and related tags across all three sets. Look for repeated situations with just a noun swapped, especially between practice and reserved questions. Check the mix of familiar subjects, unfamiliar situations and imaginative settings. |

For a private review log, a line such as `genre / ID / version / checked date / decision / revision needed` is enough. Keep any reasons involving a particular child outside the repository.

## Apply your decision

- **Approve the complete bank.** When all 300 topics are suitable, select **I have reviewed and approve all 300 topics for this child** and choose **Save bank review**. Wait for confirmation. Return to the harbour and check that the expected activities are available.
- **Hold the bank back.** Leave the approval box clear and save. If it was previously enabled, clear the box, save and reopen the game on other devices. This control applies to the whole built-in collection. Use **Family topics** for a smaller reviewed set.
- **Revise a family topic.** Choose **Edit** under Family topics. Check the wording, pool, source and tags. Inspect the preview before approving. Save a pending version if you need more time. Use **Prepare to disable** and save the disabled version to withdraw it. A wording revision keeps the original topic ID and historical records.
- **Import a collection.** Choose **Edit metadata or import JSON** to inspect the example structure and load a JSON array. Resolve the row errors, review every preview and check the source. An approval covers all entries in that batch except disabled ones. Split mixed decisions into separate batches. Use new IDs only for genuinely new material.
- **Check a changed release.** The built-in approval is a profile setting. It does not track each item’s review history. Before replacing the bank, switch it off, review the changes and approve again when satisfied.

## Automated checks for maintainers

Run `npx vitest run src/content/review.test.ts src/content/prompts.test.ts src/content/copy.test.ts src/parent/evidence.test.ts worker/worker.test.ts` using the [local test setup](acceptance.md). These checks cover the pack size and pool allocation, exact uniqueness, safety flags, restricted wording, version conflicts, review status and seen IDs. The [validator](../src/content/prompts.ts) can reject unsafe metadata and wording. It cannot recognise every sensitive association or judge whether two prompts call for substantially the same answer.

For changes to the built-in library, retain stable IDs, version genuine wording revisions and preserve historical snapshots and exposure. Check [topic metadata](https://github.com/5he11/isle-think-of-something/issues/14), [the original pack brief](https://github.com/5he11/isle-think-of-something/issues/15), [New Adventure](https://github.com/5he11/isle-think-of-something/issues/29) and the [child-safety rules](SAFETY.md). A synthetic test that enables the bank records no human approval.
