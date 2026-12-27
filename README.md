# Isle Think of Something!

*Little ideas. Big adventures.*

A private family game for practising what comes before writing. Start with a topic, collect a few words at a time, ask for a strategy if it helps and choose only when ready. A child can stop at any moment, including while a save is pending.

- **Idea Basket** supports stories, opinions and descriptions. A child can type or a grown-up can write down exactly what the child says.
- **Story Portal** offers a made-up character or observer for unfamiliar experiences.
- **Change Lab** uses optional questions about a person, goal, harmless change, action and ending.
- **New Adventure** offers previously unseen topics when a parent enables it. A child can also take a plan to paper.
- **Parent Mode** separates learning observations from island memories. It includes individual records, date comparisons, reviewable exports, backup, restore and deletion.

Adventure progression records participation and exploration, not writing skill or mastery.

![The first screen with Inkling, Crab and a lighthouse beside the parent setup button](docs/harbour.png)

## Run a local game

Use Node.js 24.15 or newer in the 24.x series and npm. A player needs only a current browser. Keep local development on loopback with synthetic data. The synthetic PIN is public.

```sh
npm ci
cp -n .dev.vars.example .dev.vars
npm run migrate
npm run dev
```

Open the local address Vite prints. Select **Parent setup**, use the example PIN from `.dev.vars.example` and read the storage notice. On this local server the D1 binding uses isolated disk state under `.wrangler`. Use **Prompts** to [review the bank](docs/prompts.md) or to add one approved family prompt. Choose **Lock and exit**, then **Start a visit**. The built-in topics stay off until an adult approves them. For scripted checks, Playwright uses its own disposable profile and simulated approval.

```sh
npm run check
npm test
npm run build
npm run verify:access
npm run verify:index
npx playwright install --with-deps chromium firefox webkit
npm run e2e
```

Run the build before both verification steps. The [signed-session check](docs/acceptance.md#signed-sessions-in-the-compiled-worker) generates temporary identities and tests the compiled Worker with a disposable D1 database. It needs no Cloudflare credentials. Playwright starts the built Worker on loopback port 4216 with a new D1 directory per invocation. The scripted reset applies only to that test server. See the [T01–T65 and C01–C06 evidence index](docs/acceptance.md) for test files and the real-device checks still required.

For a specific acceptance criterion, run `npm run verify:index -- C05` to find linked test names and line numbers. The [acceptance record](docs/acceptance.md) distinguishes automated results from checks that need a real device.

To review topics on paper, run `npm run review:prompts`. Open the resulting `scripts/prompt-review.local.html` offline and print the sheets you need. The [guide](docs/prompts.md#print-a-private-checklist) explains the three pools and how to keep the reserved topics private.

## Family use

Follow the [private deployment guide](docs/deploy.md) before entering family information. One Cloudflare Worker handles the React application, static assets and the same-origin API. The Worker verifies Cloudflare Access on every request. The PIN is a separate adult gate. D1 holds the family record. R2 is optional and unconfigured by default. There is no analytics SDK, external AI service, service worker cache or browser database.

Use **Lock and exit** before handing the device to a child. Wait for save confirmation before closing or switching devices. If a save is interrupted, stay in the same tab and use **Retry save**. The child can still stop immediately. A parent can renew Access in another tab and retry. For a conflict, go to the harbour and enter Parent Mode. Expand the topic under **Unsaved changes on this device** to compare the saved and pending versions. Use **Review local copy** to save a private file before discarding any pending changes. The app never automatically merges two versions.

Read the [parent guide](src/parent/README.md) and [storage and recovery notes](docs/storage.md). Put only synthetic fixtures in tests, issues, screenshots and commits. Invented physical-device checks belong in a specifically authorised separate protected [QA environment](docs/private-qa-plan.md), never the family island. The [current acceptance status](docs/acceptance.md#owner-confirmed-physical-qa-and-disposal) distinguishes owner-reported device acceptance, remaining checks and a separately authorised family release.

## Review and completion

Follow the [independent PR review and approval handoff](docs/pr-approval-handoff.md) for every source change: distinct exact-head code and security reviews, eligible non-author approval, verified merge and separate release decisions. The checked-in ruleset is a proposal only; it does not activate GitHub protections or grant account access.

## Development boundaries

Read the [50 design rules](docs/SAFETY.md) first. The [roadmap](https://github.com/5he11/isle-think-of-something/issues/1) defines the scope. Keep the following responsibilities separate.

| Area | Where to look |
| --- | --- |
| Versioned round, missing data, exact comparison and transitions | [src/domain](src/domain) |
| Prompt packs, operators, milestones, badges and decorations | [src/content](src/content) |
| Visit and badge predicates, catalogue and island reconstruction | [src/adventure](src/adventure) |
| Activities, provenance, optional local speech and quiet writing | [src/child](src/child) |
| Private review, adaptation, reports and manual sharing | [src/parent](src/parent) |
| In-memory queue, gate, harbour and original SVG art | [src](src) |
| Access, D1, transactional checkpoints, snapshots and recovery | [worker](worker) and [migrations](migrations) |

The [integration decision](docs/integrations.md) defers all external AI and additional sync services. Do not use observations, timing, spelling, length or assistance to grant rewards. Do not use visit history for instructional adjustments.
