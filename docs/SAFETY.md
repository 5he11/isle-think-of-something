# Pre-writing goals and child safety

[Roadmap](https://github.com/5he11/isle-think-of-something/issues/1) · [Design brief](https://github.com/5he11/isle-think-of-something/issues/2)

## Outcome

Help a primary-school player around age eight enter a topic, retrieve ideas in their own words, wait to choose and transfer the strategy to ordinary writing. The experience should feel like “I can visit this place, try an idea, ask for help, change my mind, stop when I want, and my island still remembers that I explored.”

## Implementation checklist

- Support children who can say many things about familiar subjects but get stuck trying to choose early. Capture oral fragments through a verbatim scribe. Make room for a wide factual vocabulary without requiring polished sentences, editing, spelling or grammar exercises.
- Treat knowing facts, entering an unfamiliar situation, generating a harmless change and making a choice as separate processes. Offer a third-person character or observer for an experience outside the child's life. Never infer a diagnosis, ability or emotion.
- Protect the child's ownership of content. Strategy questions can unlock thinking. Neither the game nor a language model may invent the answer. Keep all three modes usable with adventure features off.
- Document these constraints for every developer and exercise them in domain, copy and UI tests. Time played, speed, number of ideas, unlocked items, AI output, completion and avoidance of help are unsuitable measures of learning.
- Check that a player can pause, change their mind, request a clue and stop without a prompt to continue or a lost visit. Whenever the goals conflict, protect safety and autonomy first, then valid learning evidence and calm ideation.

## Numbered design rules

1. No visible countdown timer.
2. No hidden deadline.
3. No speed target.
4. No racing.
5. No leaderboard.
6. No public or private comparison with another child.
7. No point economy.
8. No score economy.
9. No stars that imply writing quality.
10. No creativity score.
11. No idea-quality score.
12. No reward for number of ideas.
13. No reward for speed.
14. No reward for cue independence.
15. No reward for avoiding help.
16. No reward for writing length.
17. No reward for finishing a round.
18. No reward for transfer-probe success.
19. No reward for adult-rated quality.
20. Never ask a child for "the best idea".
21. Do not force negative story content.
22. Do not require injury, death, fear, bullying, loss, danger or conflict.
23. Skip is always allowed.
24. Stop is always allowed.
25. Asking for help is always allowed.
26. None of Skip, Stop or Help removes adventure eligibility.
27. Do not punish breaks.
28. Do not punish missed days.
29. No streaks.
30. No daily login reward.
31. No scarcity.
32. No limited-time reward.
33. No random loot.
34. No loot boxes.
35. No competition.
36. No grinding requirement.
37. No forced completion.
38. No reward preview during ideation.
39. No "almost unlocked" message while thinking.
40. No progress bar during generation.
41. No prompt to keep playing after Stop is pressed.
42. Keep idea generation separate from selection.
43. Preserve the child's exact wording.
44. Game-generated scaffolds and child-generated ideas must remain distinguishable in the data.
45. Allow only parent-authorised first-party Cloudflare saves and service traffic. No other gameplay transmissions. (Updated cloud design.)
46. Parent controls export and deletion.
47. The adventure reward layer and instructional cue adaptation are separate systems.
48. Adventure progression must never be interpreted as writing mastery.
49. Instructional cue levels must never be shown as child "levels".
50. Safe stopping has higher priority than retention.

## Maintaining these rules

The groups below cover the numbered rules. Use the [test index](acceptance.md) to find the source tests and outstanding device checks. Before enabling the game with family records, verify the actual words, controls and authorised sign-in in addition to automated results; any invented-data physical checks belong in separate specifically authorised [private QA](private-qa-plan.md), not the family site.

| Rules | Check after a change | Local evidence |
| --- | --- | --- |
| 1–4 | Leave a round idle for an hour, pause and resume, then check the controls for any speed or time target. | T04–T06, T38–T39 |
| 5–11 | Inspect child copy, the Explorer Book and the two independent adult panels. Look for any grading, ranking, competition or economy. | T19–T21, T55, T61–T63 |
| 12–19 | Change length, number of fragments, help, completion, transfer, timing and parent assessment. Keep visit eligibility and milestones identical. | T09–T12, T16, T19–T21, T39, T59 |
| 20–22 | Scan authored questions, prompts, tags, badges and templates. Read prompts aloud during [human review](prompts.md). | T31–T33, T55, T61 |
| 23–26 | Try Help, Skip and Stop from a topic, during a clue and while saving. Confirm one eligible visit at most. | T06–T12, T54, T56–T58 |
| 27–36 | Revisit after a long gap, at each threshold and after the final chapter. Inspect choices for scarcity, chance and pressure. | T23–T27, T55, T60, T64 |
| 37–41 | Check a partial round, an interrupted save, an optional paper activity, a deferred decoration and every quiet exit. | T06–T08, T18, T23, T54–T56 |
| 42–44 | Collect before choosing, mix sources, use a character and confirm a scribe’s words. Compare the saved fragments byte for byte. | T01–T03, T30–T32, T34, T36–T37 |
| 45–46 | Check the Worker identity gate, adult permissions, approved origins, caches, logs, backup, export and deletion in isolated synthetic tests. Verify signed-out refusal on a separately authorised protected deployment; never exercise invented records or destructive tests on the family site or repeat accepted live checks. | T41–T49, C01–C05 |
| 47–49 | Vary island state without changing instructional evidence. Inspect support descriptions, missing outcomes and cautions on exports. | T17, T31, T40, T48–T49, T61–T65, C06 |
| 50 | Stop during network loss, active motion, a clue or a reveal. Check the screen again when the pending response arrives. | T05–T08, T51, T56, C03 |
