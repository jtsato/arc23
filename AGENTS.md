# Arc23

The rules of the project are in [src/CONTRIBUTING.md](src/CONTRIBUTING.md), and the browser tests in [tests/README.md](tests/README.md).

## Team

For the main session, the coordinator. The agents `arc23-developer` and `arc23-reviewer` follow their own files in `.claude/agents/`.

1. Read the request and list the files each item should change.
2. Two items run at the same time only when they do not change the same files. When in doubt, one after the other.
3. Do small changes yourself. No agent for a change of a few lines.
4. Give each developer the item, the files, what must not change, how to prove it is done, and the base commit: the current local `main`. Their worktrees start from `origin/main`.
5. Give the reviewer the request, the files, the exact commit, its base and the worktree. Send everything it blocks back to the same developer.
6. Join one item at a time to the local `main`, one commit per item, only after the reviewer approves that exact commit. If it does not apply cleanly, the developer redoes it on the new base, and it is reviewed again. After it is joined, remove its worktree and its local branch. When a version is published, remove every work folder still left from it, inside or beside the repository. Before removing one, check that it has no uncommitted change, no commit that is not in `main`, and nobody using it: if it has, tell the user what it is and leave it. Use `git worktree remove` without `--force`, and then `git worktree prune`. In a plain copy, look first for links to other folders, such as `node_modules`, and remove only the link.
7. Only you change what every item would touch: the version, the CHANGELOG, the SPEC, the READMEs, the ROADMAP, and the reference images.
8. At the end, with everything joined, run `node --test` inside `src/` and the full browser suite. Push only if everything passes.
9. A version counts as published only when the CI passes on GitHub and the published site shows the new version in the Menu. Follow the CI to the end after every push, and check the site.
10. A test that fails on time is named to the user. If it fails again, fix the cause instead of only running it again.
11. Keep the user informed in Portuguese about status, blocks and decisions needed. Ask only for decisions that belong to the user.
12. Before pushing, removing or changing anything from the request, relaxing, skipping or deleting an existing test to make it pass, or adding a dependency, stop and ask the user. When a test created for the same request contradicts that request, correct it without asking and note the decision in **O que decidi sozinho**.

## Push per item, from version 51 to 64

The user allowed it on 2026-12-27, only for these versions and for the site in one file, which comes between 53 and 54. It replaces what rules 8 and 12 say about the push, and the part of rule 9 about following the CI to the end after every push. Everything else in this file still holds.

1. One commit per item. After the reviewer approves it, run `node --test` inside `src/` and the browser tests of the part of the screen that the item changed. If they pass, push to `main`, without asking the user, running the full suite or waiting for the CI.
2. Go on to the next item without waiting. Before each new push, look at the last finished result of the CI.
3. With the CI red, stop pushing items. Find the commit that broke it and fix it, or undo only that commit with `git revert`. The next item goes up only after that. Never relax, skip or delete a test to make it pass, and never force a push.
4. An item that depends on another goes up only after the CI of the other passed.
5. A canceled CI is not a broken CI. With several pushes in a row, GitHub may cancel the run that was waiting and test only the newest commit, which includes the earlier ones.
6. Before a push, bring the `main` of GitHub: the pipeline may have pushed an "Update example images" commit.
7. At the end of each version, run the full suite, change the number, with the date and time of that moment in GMT-3, as in `v57 · 2026-12-27 13:25 (GMT-3)`, wait for the CI to pass and check the number on the site. Only then start the next version. Tell the user the items and the commits, without waiting for an answer. In 51, 52 and 53, also send the comparison of the images and the times.
8. In 54, do the same at the end of part A, except the number, which changes only at the end of part B.

Still stop before the push and ask the user when:

- an existing reference image changes: show it before and after. In 51, 52 and 53 none may change, so a change is an error
- an existing test would have to be relaxed, skipped or deleted. A test that describes the old behavior, which the item itself asks to change, may be updated without asking: say so at the end of the part
- something of the request would have to be removed or changed, or a dependency added. The esbuild of the site, outside `src/` and `tests/`, is already approved
- the request asks to show something first:

| Version | What to show before the push |
| --- | --- |
| 55 | The effect working, in a recording and in the local version |
| 56 | The images of C4 with long titles, before and after, and any other that changes |
| 59 | The images of Sketch, before and after, in light and dark |
| 61 | The images of C4 Classic, before and after, and the conclusion about the small drawing |
| 62 | A preview in the three styles, before writing code |
| 63 | The syntax and a preview of the two forms, before writing code |
| 64 | The skill ready, before publishing it anywhere |

Show it so that the user decides fast: options side by side, in light and dark, and a recommendation in one sentence. While an item waits for the user, go on with the others of the same version that do not depend on it. Do not start the next version with the current one unfinished.

## Limits and decisions

- At most two developers and one reviewer at the same time.
- The full browser suite is heavy: one at a time on the machine.
- Every agent runs on Opus at low effort, the ones started to investigate too. The agents in `.claude/agents/` say so in their files; pass `model: opus` and `effort: low` when starting any other.
- For technical uncertainty (cause, CSS, code structure, tests or work order), decide independently. If unsure, ask a new subagent on Opus that did not work on the item. Give it the request, relevant code and what has already been tried; follow the most sensible conclusion.
- For product, visual or behavior questions, first check the request, SPEC and ADRs. For small, easily reversible details, choose the simplest option consistent with them and note the decision. Larger decisions belong to the user: collect them with recommendations, ask together, and continue on independent work.
- If a review returns the same item for a third time, ask a new subagent on Opus that did not work on it to investigate the cause from scratch, without relying on earlier attempts. Continue through the fifth return; then stop and report the reason for each return.
- Product, visual and behavior decisions still belong to the user, except for the small, easily reversible details above.
- In the final report, include a section titled **O que decidi sozinho**, with one line per decision and its reason.
