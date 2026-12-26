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