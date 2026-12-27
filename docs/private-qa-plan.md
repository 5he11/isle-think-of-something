# Private disposable QA proposal

This is a proposal and rehearsal guide, not permission to deploy, change an Access policy, create resources, expose a local service or use real family data. The [merged source](acceptance.md#merged-restore-and-accessibility-source) has passed its source integration gate; the existing family deployment was not updated by that merge. Complete the remaining physical and optional speech checks on invented data, and handle deferred live Access renewal separately as described in the [device checklist](device-checks.md).

## Choose the least invasive safe route

| Path | Can establish #36, physical C02 and #45? | Can establish genuine live Access renewal? | Cost and limits |
| --- | --- | --- | --- |
| Existing isolated local loopback Worker/D1 with two **already authorised encrypted per-device loopback forwards** | Yes, if both actual devices can use the same test island through their own loopback endpoint, and a real local-only recogniser is supported. | No. Local identity is synthetic. | No new cloud resources; depends on an already usable, authorised private host and device forwarding. |
| Direct LAN bind, public development tunnel, host-rewriting proxy or public preview of the family Worker | **No. Do not use.** Local development deliberately bypasses family authentication only on loopback; the family preview can still share real resources. | No trustworthy evidence. | Exposes or weakens a required boundary; not a permitted shortcut. |
| Separately authorised private QA Cloudflare Worker and new empty synthetic D1 | Yes, after exact privacy and resource verification. | An actual natural expiry of its independent test Access session is useful evidence, but the previously deferred live family renewal remains separate. | Free only if the account's actual plan, included capacity and usage are verified; no paid plan or automatic extension. |

The [identity check](../worker/access.ts) only accepts `LOCAL_DEV` with a localhost/loopback URL. A normal non-loopback request must be HTTPS and carry a valid signed Cloudflare Access JWT for the configured issuer and audience. Do not alter that check, use a tunnel to rewrite the request as localhost, publish the local development server or replace authentication. If an already-authorised host and encrypted forwards are available, bind the synthetic server exclusively to 127.0.0.1, require existing per-device authentication before the forward, give each device only its own loopback endpoint, verify no public/LAN listener and close the forwards afterwards. If this cannot be verified, that path is unavailable. Do not use a real family browser session, credentials or D1.

Independent browser engines on Linux can rehearse the same data transitions but do not replace physical checks. A local-only private island cannot prove the protected-origin installation or real Access renewal; the former was already parent-confirmed, the latter can be observed independently when the existing session naturally expires. Do not repeat those accepted physical sign-in actions or modify production simply to create a QA environment.

## Local rehearsal and evidence

Use a fresh isolated checkout of the exact reviewed main, the pinned Node version and dependencies, and **only** the public synthetic settings:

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

Run these on a suitable isolated Linux test host. In the mixed-engine rehearsal WebKit uses a touch tablet viewport, Firefox uses a desktop viewport, each has a separate browser context, and the [tests](../e2e/devices.spec.ts) use disposable loopback D1 to verify note conflicts, stale Settings/Prompts and same-revision restore conflicts. The browser config disables Wrangler skill updates, metrics and error reports; testing must not reach a live origin or use account credentials. Install browser prerequisites where needed, not as part of a family deployment. For a replay of the full matrix see [acceptance](acceptance.md#reproduce-the-automated-checks). This evidence is synthetic, not a claim of a real physical device.

## If no safe pre-existing local forwarding path exists

Proposed resource scope, pending a specific owner decision:

- **Exactly one separate QA Worker** (proposed name `isle-think-of-something-qa`) and **one new empty QA D1 database** (proposed name `isle-family-qa`) in the already-authorised account, verified distinct from the existing family deployment and database. Use the reviewed merged application's exact code/tree, placeholder-free **private test configuration** kept outside Git, fresh migrations on that QA database only. No R2 binding, cache rules, logging or observability setup, analytics, AI, domains purchase, paid runner, subscription upgrade or external integrations. No production route, binding, secret, record, backup or Access change.
- A single new narrowly scoped **QA-only Worker-specific Access application covering All traffic**, only the parent's already approved address(es), one-time code sign-in, independently generated test-only audience and distinct test PIN. Do not add an email account/identity, use a bypass/service token or account-wide policy, reuse production JWT audience/PIN, change the existing Access session duration, existing access rules or production app. No credential or actual address in Git, reports, shell history or chat. Owner enters any sign-in codes or secrets privately through the provider's supported controls. If the new QA-only Access app is not permitted, stop.
- Initially no public route, disabled workers.dev and all previews; only after the QA-specific protection and distinct bindings are verified may a **single protected test hostname** be enabled (the existing free workers.dev namespace is the preferred no-purchase option if available). Confirm signed-out refusal at page, manifest, assets, child and parent API and disabled aliases/previews. Never open the test origin anonymously; never enable `LOCAL_DEV` on Cloudflare.
- Use only the short adult-operated test script in [device checks](device-checks.md), no family records/audio and no sharing the private origin publicly. Limit to the named acceptance checks, a small synthetic history, and the approved test window. Record revision, platform and outcome without retaining content or sensitive metadata. After checks, close the test access and remove only the QA resources under a specific approved cleanup scope; keep production untouched. Do not assume provider retention disappears instantly.

### Free-capacity preflight (must pass before any provisioning)

The [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) describe free-tier request, CPU, storage and database allowances. [Cloudflare Access](https://www.cloudflare.com/plans/zero-trust-services/) offers a Free tier up to 50 users. [Worker-specific protection](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) and [workers.dev routing](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) describe the protected test-host option. These are published plan limits, **not a guarantee the particular account has free capacity**. As checked on 27 December 2026, published reference limits include 100 Workers per Free account, 100,000 Worker requests/day, 10 D1 databases on Free, 5 million D1 rows read/day and 100,000 rows written/day, 500 MB/database and up to 50 Access users. CPU/data limits still apply to each operation; quotas are shared with other projects.

Verify the actual Workers/D1 and Access plan, account's included resource count and today's remaining shared usage in the provider dashboard or via an authorised read-only billing/usage connection. Count live resources only as needed; never inspect family D1 contents. Allow a small test budget (suggest at most 1,000 Worker requests, 100,000 D1 row reads, 10,000 row writes, 5 MB of new synthetic storage for this exercise); stop early if actual shared headroom is absent, cannot be verified or quotas are exceeded. These are conservative intended ceilings, not measured cost or provider limit settings. No spending approval, plan change or use of paid capacity is implied. If free status/headroom or the supported protected route cannot be established, use a verified private local alternative or leave physical checks untested.

## Owner's one decision

If an already-authorised secure two-device loopback forwarding arrangement is usable, prefer it; no deployment is needed. Otherwise the owner can authorise **only the above temporary, separate free-capacity QA resources and QA-specific Access protection**, conditional on verifiable free plans and headroom, followed by verified cleanup of those exact disposable resources. Do not touch the existing family deployment or any live Access setting. If the free-capacity check fails or an action needs greater scope, stop and report the exact blocker instead of spending or loosening protection.

The adult then follows the [combined device checklist](device-checks.md) on a real touch device and laptop (and additional available supported devices), including the optional real-local speech check only on a verified local-only engine. Report pass/fail/untested, no credentials or family records. The deferred existing live Access renewal can be confirmed privately after natural expiry with no provisioning or change to that policy. Any later update of the protected family deployment needs separate explicit release approval and the [private deployment preflight](deploy.md); QA or a source merge does not authorize it.
