# Child language review

[Issue 37](https://github.com/5he11/isle-think-of-something/issues/37) covers British English, avoiding pressure and keeping the child's words intact.

## Where to make changes

Use [childCopy and its formatters](../src/content/copy.ts) for the game, harbour, optional character dialogue, decoration choices, accessible names, app messages and artwork labels. The screen components decide when to show each line. Only the optional harbour conversation introduces the island joke.

Topics and tags, operator questions, change categories, badges, milestones and cosmetic options live in their own [content catalogues](../src/content). The [inventory check](../src/content/copy.test.ts) reviews those alongside interface text, JSX, templates and accessibility labels. It also checks the complete wording of generated clues, character questions, speech confirmations, equipped choices and save messages with neutral sample values.

[The shared rules](../src/content/copyRules.ts) flag ability labels, comparisons, quotas, deadlines, reward teasers, replay requests and common American spellings. The game uses “harbour”, “colour” and “favourite”. “Practice” is the name of a topic set. The [prompt validator](../src/content/prompts.ts) applies the same checks to authored topics and tags. There are no exceptions for writing topics. A future exception would need explicit parent review of the exact prompt and a reason the term is essential and carries no judgement.

Keep parent reports, test fixtures and family writing outside the scan. Apply language checks to authored instructions before inserting the child's words. Leave spelling, fragments and spaces untouched in names, context, ideas, speech and stretches. Never send a draft as part of a Help, Pause or Stop checkpoint.

## Reproduce the review

Run these checks from the repository root with dependencies installed.

```sh
npx tsc --noEmit
npx vitest run src/child src/content src/Harbour.test.tsx
```

The [rendered copy tests](../src/child/copy.test.tsx), [round tests](../src/child/ChildGame.test.tsx) and [harbour tests](../src/Harbour.test.tsx) use synthetic records and simulated responses. The following states were checked locally.

| State | Observed wording and behaviour |
| --- | --- |
| First Help | The requested question appears with “Explorers use clues when they want them.” The next clue omits that reminder. A missing or flagged earlier clue uses the current operator question without rewriting history. |
| Typing, character and stretch | With an earlier save confirmed, “These words are still in the box.” replaces the save message while the child edits. Deliberately unconventional spelling and spacing survive confirmation. |
| Skip, selection and paper | Skip offers a different topic or the harbour. Empty selection Help says “You can finish without choosing.” Quiet time Help says “You can stop here.” |
| No rewards | Starting, asking for Help, finishing and returning to the harbour work without a badge or decoration message. |
| Harbour and decoration | The conversation is optional. An equipped symbol reads “Flag symbol · Shell”. “Pick one you like.” sits with “Choose later”. A failed choice can be deferred or skipped. |
| Connection loss | Opening offline asks for help with the connection. An unsuccessful checkpoint says “Not saved yet.” Retry remains available. |
| Stop | “Stopped.” appears immediately. A late confirmation can change the save message. It cannot reveal a reward, start a new visit or ask the child to return. |

The rules catch known phrases. A person still needs to judge tone, reading difficulty and suitability for the individual child, review the [topics](prompts.md) before approval, and check announcements on the family's devices. These checks used no family records or live speech.
