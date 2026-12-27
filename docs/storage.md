# Family records and recovery

The Worker serves one family per deployment. Only a parent can enable saves. Cloudflare Access sits in front of the whole site. The Worker verifies the Access JWT signature, issuer, audience, expiry and identity before serving assets or data. Configure an allowlist of parent addresses in the Access application. Use separate Access policies and databases for any non-production deployment. Keep the local development exception out of deployed settings.

## Authorisation

Set `PARENT_PIN` as a Worker secret with 6 to 128 characters on one line. Use a private PIN or a longer passphrase. Case, spaces, leading zeroes and symbols must match exactly. An all-whitespace value is invalid. Five PIN attempts are permitted per Access identity in a five-minute window. A successful check resets the attempt count and creates an opaque adult session bound to the Access subject. It expires after 30 minutes or when the current Access identity token expires, whichever comes first. Renewing Access does not extend Parent Mode. If an authenticated parent request is refused or redirected to sign-in, the game immediately hides the private tools and asks for the PIN again. Unsaved form edits can be lost. Pending child saves stay in the original tab. The tab holds the token in memory. The database stores only its digest. Leaving Parent Mode requests revocation. Before the browser caches a live page for Back or Forward navigation, the game removes private views, clears unsubmitted PINs and asks the Worker to revoke the session. A [restoration check](acceptance.md#restoring-parent-mode-from-browser-history) covers browsers that return a page from memory. A lost connection can delay revocation until expiry, so close the parent view before handing a device back. If Access expires, renew the family session in another tab before retrying, leaving the original tab open. Never include personal details, a PIN or an Access token in a URL or issue report.

## Commit and replay

Each D1 write compares the revision read at the start of the operation in the first statement of a transactional batch. A failed check rolls the whole batch back. Checkpoints also compare round revision and reject changes to existing fragments. The database enforces unique IDs for rounds, prompt versions, requests and reward events. A retry with the same request ID receives the original acknowledgement revision. Parallel writes may conflict, including simultaneous changes to different records. Check the current saved version before resolving a conflict. An unconfirmed tab is the only copy of its pending work.

Each new standalone paper observation carries a random `observation_id` in its JSON record. Retries in the open form reuse the ID. A matching record returns success without a new row or profile revision. A different record with the same ID returns HTTP 409. The profile revision guard covers simultaneous submissions. A failed history refresh after a confirmed write can be retried without another write.

A new form generates a fresh ID, allowing identical answers on different attempts. Backups preserve the IDs and reject duplicates. Older backups without IDs still restore, and older tabs without IDs retain their original append behaviour. Finish pending work before reloading a tab to use the new form. No table migration is required.

A resumed visit stops being available from the harbour as soon as a new checkpoint is queued. During a failed Stop or Skip, the server may still have the earlier active round. Returning through Parent Mode leaves the exit in the queue and keeps that older copy out of the harbour. Retry in the original tab and wait for confirmation before closing it.

Parent Mode sends the settings revision it loaded when saving either Settings or a bank review. The Worker checks the profile and preferences before accepting the edit. A child saving a round leaves this revision unchanged. Only **Prompts** can change approval of the built-in topics.

If the game reports that settings changed or a tab is out of date, keep the draft open. Open the game in a fresh tab and unlock Parent Mode. Compare the saved choices, then reapply only the changes you still want. This also applies to tabs opened before the revision check was released. Once any pending saves are confirmed, reload older tabs. A saved approval remains in place.

Round schema 2.0.0 stores ordered ideas, independently editable observations, clarifications, assistance, cues, paper records, timing consent and export history as validated JSON. Parent updates accept only the fields belonging to the parent. A child checkpoint cannot change a parent note. Support settings are computed from assessed rounds in insertion order whenever a family session loads. Corrections and deletions therefore change the evidence used for the next round. The island is derived from a separate, versioned event log. Its startup repair replays committed facts without evaluating historical activity under new rules.

A New Adventure needs a connection to reserve a topic. Migration 0003 adds a table of claims keyed by profile, prompt and round. The first confirmed checkpoint exchanges the claim for a permanent exposure. Other devices exclude claimed topics while the request is in flight. Stop and Skip before display request cancellation without adding a visit, learning record or resumable round. If the connection drops or the browser closes before either confirmation or cancellation arrives, the topic can remain unavailable on that database. This conservative choice prevents a possibly seen topic being offered as new. Unconfirmed claims contain no answers and are outside the portable family record.

When a child resumes on a device, the game receives the confirmed spoken words. It omits the original recognition and correction entries from that response. On later saves the Worker checks the IDs and order of existing fragments and restores the withheld entries from D1. Parent history and backups retain the complete text record. Restoring a speech round recalculates idea counts using only confirmed child entries and checks the recorded input methods.

The local Miniflare integration suite applies the SQL migrations to an isolated database with synthetic data. Run `npx vitest run worker src/adventure`. Production migration and recovery require the correct database binding and separate authorisation. Take a private parent backup before changing a live schema.

## Deletion and restore

Deleting one round requires the revision displayed in Parent Mode. A stale review cannot delete another device’s later note, even if the parent chose to rewind the island. Reopen the round and check the current record before deciding whether to delete it. For an older browser tab, reload once all saves have finished.

Deleting a round preserves the minimum seen-topic ID so that a previously viewed transfer prompt cannot be offered as fresh. A tombstone contains only the opaque round ID and profile ID to reject delayed writes. Keeping the island retains events without the child's text. Removing linked events rebuilds the island and keeps chosen decorations in retained history unless the parent requests rewind. Delete all removes the profile and dependent rows, including exposure history and tombstones. Parent sessions are revoked. Previously downloaded files remain with the parent.

A full backup excludes credentials, adult authentication sessions and PIN attempts. It includes the anonymous round groupings used for the parent engagement view. Version 1.1.0 adds standalone paper writing to the version 1.0.0 file. Restore validates the complete file before a single replacement transaction. A restore replaces the current profile and can bring back previously deleted records. Review the file first. A replacement request is limited to 25 MB and individual D1 records must fit the provider's row size limits. Keep separate dated copies when needed. Never add backups to the repository.

File validation records which version of the family record the preview would replace. Choosing another file cancels the previous review. If another save arrives between preview and confirmation, the Worker refuses replacement. Check the new records and run **Validate and review** again if you still want to restore. Confirming a restore does not change the file format. After **Lock and exit**, an older active round can continue from its restored revision in the same tab. The game preserves any pending requests and their original retry IDs.

A file or snapshot restore starts a new save generation, even when it restores the same profile ID and round revision. D1 writes from a previously loaded copy are refused rather than applied to the restored record. Retrying a checkpoint reads its receipt and the associated round and island from the same generation. This marker is not a credential and is not included in a backup; no database or backup file migration is needed.

If another device restores while a visit is offline, leave the original tab open. In Parent Mode use **Review local copy** to preserve the unconfirmed words privately before discarding anything. Compare with the restored island and re-enter only what you still want. Reload older clients after pending work has been recovered; they cannot save into a replacement they have not loaded. This protection does not make optional R2 cleanup and D1 deletion a single transaction (see below).

### Restoring across releases

A backup records the exact prompt text and version on each round and includes all versions of private family topics. The optional `bank_versions` field records which built-in collection was installed. Files without that field use the original collection as their reference. If the installed collection has changed, review it again in Parent Mode before starting new built-in topics. Restoring keeps previously seen IDs, including retired topics and topics from deleted rounds. An edit cannot make a familiar topic unseen.

The Worker checks old records against an immutable archive of the original public prompts in `worker/backup-topics-v1.json`. The archive serves only restore validation. Changing wording requires a new version. Preserve the outgoing release’s wording, genre, pool and stable ID in the archive before retiring another version. Unknown versions or mismatches stop the restore before replacement.

Backup format, round schema, reward rules and catalogue versions are independent. A later catalogue in the same major series can add decorations and pools while keeping the original slots, IDs and historical event versions. Restore rebuilds visit counts from the deduplicated log. It refuses a newer or incompatible major catalogue, missing items, unsupported historical offers or inconsistent equipment. Use a compatible app release or an explicit migration before retrying. An earlier version must never reuse an item ID for a different decoration.

[D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) is provider-level recovery. On Workers Free, previous database states can remain recoverable for seven days. A restore affects the entire database, including other changes made since the recovery point, and can reintroduce deleted data and old parent sessions. Stop new writes first, preserve the current state privately, review the recovery point with the parent and revoke adult sessions after recovery. Prefer the parent file restore for an individual family recovery.

## Optional private R2 copies

No R2 subscription, bucket or schedule is configured in the core application. Downloadable backups work without it. [R2 sign-up](https://developers.cloudflare.com/r2/get-started/) has its own checkout. R2 Standard currently includes 10 GB-month of storage, 1 million Class A operations and 10 million Class B operations per month, shared across the account. Usage over the allowances may incur charges. Check [current pricing](https://developers.cloudflare.com/r2/pricing/) before enabling it.

Only after a parent opts in, use a dedicated private bucket for this deployment. Disable public access, including the development URL and any custom domains. Set [object lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) to expire objects under each prefix below. This ensures cleanup even when nobody uses the game.

| Prefix | Expire after |
| --- | --- |
| `isle/v1/7/` | 7 days |
| `isle/v1/30/` | 30 days |
| `isle/v1/90/` | 90 days |

Bind the bucket as `BACKUPS` only after configuring those rules. Leave it unbound for a core installation. The app never provisions a bucket or subscribes to a paid service. In a deployment with the binding, new uploads start switched off in Parent Mode. Existing copies can still be listed, downloaded and removed.

1. Open **Parent Mode → Family data** and allow one new snapshot. Choose 7, 30 or 90 days.
2. Review the full record, including private names, the child's wording and adult observations. Looking at this preview creates no R2 object. Confirm the chosen retention period and select **Create snapshot**. New uploads switch off again after a successful save.
3. Check the receipt or list the stored copies. Each entry gives the UTC creation date, backup format version, file size and retention period. After an interruption, check the list before making another copy. If another device changed the family record during review, start a fresh review.
4. To recover a snapshot, open **Review stored copy**, inspect the data and select **Validate for restore**. The same validation and confirmation steps apply as for a downloaded file. The Worker rechecks the stored object and current family revision at confirmation. An expired, deleted or changed object cannot be restored from a stale preview.

The Worker uses an opaque random name under the retention prefix. It sets private, no-store caching and places only the format version in custom metadata. It checks expiry on reads and removes expired objects when listing the bucket. Provider lifecycle removal can lag the retention date. A snapshot must fit within 24 MB. There are no scheduled uploads or file attachments. Keeping a private downloaded copy remains an option when R2 is unavailable.

Deleting a single round leaves prior snapshots intact. Remove those copies separately if appropriate. Delete all requests removal of all managed copies before deleting D1 data. D1 and R2 do not share a transaction. On a partial failure, inspect the bucket and retry deletion. Keep the binding available until every managed copy has been removed. Unbinding the bucket does not delete its contents.

### Checking an optional deployment

Run `npx vitest run worker/worker.test.ts -t C05` for synthetic Miniflare tests of absent storage, disabled creation, parent-only access, recovery, expiry and failed operations. Before using an existing private bucket, separately check its public access and lifecycle rules in Cloudflare. The binding alone cannot verify those settings. Use disposable records only in a separately authorised isolated test deployment/bucket to confirm the private restore path and removal, then delete those exact test snapshots. Do not exercise restore, deletion or invented data on the actual family production database or existing production snapshots.
