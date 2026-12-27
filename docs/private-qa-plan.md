# Private device QA and production boundary

This plan documents the owner's selected real-device path, not a release command or permission to change a live service. The [merged source evidence](acceptance.md#merged-restore-and-accessibility-source) remains separate from the final physical acceptance. The owner chose the existing protected production site for adult-operated invented-data tests and explicitly declined creating a separate QA deployment. No new Worker, D1, Access application, tunnel, paid resource or provider setting is part of that decision.

## Existing isolated TEST work

The owner gives standing approval to ordinary test operations in a **positively identified, already isolated TEST environment**: run builds and synthetic checks, prepare/reseed/reset its disposable local test state and create, edit or remove invented test records without seeking individual operation approval. Confirm isolation and ownership before every action. Do not infer that a browser is isolated merely because it is incognito or on a different device. This TEST-only authority does not authorize deploying or creating any new remote environment, modifying Access, public routes, permissions, credentials, provider configuration or infrastructure, incurring expense, touching real family/production data, sharing private information or voice/audio. If the resource boundary is uncertain, stop. Existing real family PROD is not TEST.

## Local automated rehearsal remains the default

Use the locked checkout and public synthetic settings on the isolated Linux test computer, never the family Worker/D1:

```sh
npm ci
cp -n .dev.vars.example .dev.vars
npm run build
npm test
npm run verify:access
npm run verify:index
npx playwright install --with-deps firefox webkit
ISLE_WEBKIT_TABLET=1 npm run e2e -- --project=firefox e2e/devices.spec.ts
```

The [mixed-engine tests](../e2e/devices.spec.ts) use WebKit's touch viewport and an independent Firefox desktop context, shared disposable loopback D1 only. The local config turns off optional Wrangler updates and telemetry. Install pinned browser prerequisites before testing; run offline/loopback-only where supported. See [reproducible verification](acceptance.md#reproduce-the-automated-checks). Do not claim native physical keyboard/touch, real local ASR, family login or provider renewal from simulation. Whole-profile file/snapshot restores, deletion/rewind, quota failures, direct API races, conflicting settings and induced outages remain **local synthetic-only** tests. Do not reproduce those against the live deployment.

Direct LAN bind, a publicly accessible dev tunnel, rewriting Host to localhost, an anonymous preview or reusing production database bindings for local tests is not permitted. The [identity check](../worker/access.ts) only admits `LOCAL_DEV` on the loopback URL host; ordinary non-loopback requests require a valid HTTPS signed Access JWT for the configured issuer/audience. Do not relax that check or change production settings. No separate private QA test island is to be provisioned.

## Production device check, selected by the owner

The adult personally runs the [short device checklist](device-checks.md) only in the protected site after the relevant application revision is verified live. Use a small number of clearly invented Practice rounds, exact unique QA markers and invalid/unassessed test observations. Do not open, edit or delete a real family round. No New Adventure or reserved evaluation topic, no persistent parent setting changes, no decoration selection, no recordings, real child data or credentials in evidence. Do not start while actual work is pending on any device. The app does not provide a separate synthetic sandbox within the live family profile.

There is an unavoidable narrow real-state effect: choosing even an ordinary Practice topic records exposure, adding words/Help can record an eligible participation event, and deleting one identified synthetic round keeps an opaque deletion marker and minimum seen-topic ID. The non-destructive cleanup choice **Keep island history** removes only the synthetic round's words and notes without rebuilding, rewinding or wiping island history; some QA visit history may remain. Do not claim zero impact. Never select rewind/remove-linked-events, delete all, restore or change real records to make the test appear clean. If this small disclosed residual is unacceptable, stop; a physical live test cannot prove zero modification to the existing family's island. The adult may leave a clearly marked unassessed/excluded test record rather than risk choosing the wrong one. See [storage semantics](storage.md#deletion-and-restore).

The optional speech gate must prove a genuinely local offline transcript with correction, explicit provenance/confirmation, cancelled/ended capture, original fallback and corroborated platform audio privacy on an actual supporting device. Use adult invented words only; never enable cloud recognition, obtain child audio or treat a simulated transcript as evidence of actual recognition. If the device cannot verify local processing/retention, leave the optional issue unaccepted. A page-level no-upload check cannot establish what the OS/browser speech service retains.

The natural live family Access renewal remains separately deferred until expiry. Do not shorten the session, revoke it, change its policy, cause an interruption on an actual visit, repeat previous backup/installation/Back confirmations or request secrets or records. A brief parent confirmation after natural renewal is enough; report only the outcome.

## Verify release revision before asking for the device checks

On 27 December the provider's read-only deployment metadata showed the current protected Worker at version 19, annotated as the earlier browser-history privacy fix. It was deployed **before** the source-only restore/keyboard changes in [#49](https://github.com/5he11/isle-think-of-something/pull/49), and its annotation contains no exact source SHA. It cannot establish the later keyboard-pan or restore-generation behavior on the physical device. Earlier confirmed protected backup, standalone installation and Back privacy are retained evidence, not requests to repeat. Do not ask the adult to run the new acceptance script on an outdated/unverified runtime and later repeat it after an update.

A separate, explicit owner release decision is necessary for the newer existing Worker version; consenting to adult-operated production tests is **not** consent to deploy or alter production configuration. If authorised, use the existing private deployment path in [deploy.md](deploy.md), only the already independently reviewed merged application code (the #49 runtime; subsequent accepted docs-only changes are not new application logic):

- Confirm current live version, exact reviewed source/tree and no pending child work. Do not read family records, backup files, PIN or sign-in codes. The #49 source delta does not add/change database migrations; do not run any remote migration, import, restore or delete. Stop if the current app/DB schema compatibility or expected protected resource identities cannot be established from safe metadata.
- Build in isolated Linux with the public local fixtures excluded from deployment; inspect exact compiled client/Worker and existing private configuration. Strictly inherit the current D1 binding and existing three production secrets (binding names/types only, never their values); no new D1/R2 binding, Access issuer/audience/policy, PIN, custom domain, worker route, preview, account setting, logging, permission, subscription or automatic build change. No `LOCAL_DEV` in the deployed version. If these exact conditions cannot be verified, stop and report.
- Preserve the existing version as rollback candidate, verify candidate bindings/routes and disabled previews before switching any traffic, and only as explicitly approved deploy that version to the same protected Worker. Verify the resulting active version and its reviewed source provenance, unchanged provider bindings/settings and signed-out refusal for the expected page, manifest/assets and both API boundaries. Do not inspect signed-in records in the agent. If any privacy/compatibility check fails, stop and report; use the explicitly agreed rollback path without changing records or settings.
- Only after the exact reviewed revision and privacy gates are verified, give the adult the ordered [device checklist](device-checks.md) and collect pass/fail/untested outcomes. Actual #36/#40/#45 gaps remain separate from source merge and deployment. Do not issue broad PROD permissions, modify live Access or claim release acceptance from local simulations.

Any eventual production deployment, rollback or change beyond the exact authorised scope remains separately governed. No additional test resources or settings are proposed.
