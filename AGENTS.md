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

## Time and usage

1. Finish and publish a release before starting the next one.
2. No agent watches a test or a build. Start the full browser suite, the CI and the check of the site as a background command that ends by itself, and go on only when it ends. Do not ask for its progress in the meantime.
3. Send the output of those commands to a file. If they pass, read only the summary. If they fail, read only the failures.
4. Do not run the full suite again on a commit that already passed it.
5. When the usage limit stops the work, leave the session open: it goes on by itself after the reset. Then check `git status`, the commits and the CI before going on, and repeat nothing that is done.
6. Before a pause that needs the user, finish what does not depend on the answer.
7. For each release, write down the time of: start, delivery to the review, each return, approval, end of the local suite, push, and published. Also how long it was stopped by the usage limit, and how long it waited for the user.

## Limits and decisions

- One developer and one reviewer at a time. A second developer only when the user asks.
- The full browser suite is heavy: one at a time on the machine.
- Every agent runs on Opus at low effort, the ones started to investigate too. The agents in `.claude/agents/` say so in their files; pass `model: opus` and `effort: low` when starting any other.
- For technical uncertainty (cause, CSS, code structure, tests or work order), decide independently. If unsure, ask a new subagent on Opus that did not work on the item. Give it the request, relevant code and what has already been tried; follow the most sensible conclusion.
- For product, visual or behavior questions, first check the request, SPEC and ADRs. For small, easily reversible details, choose the simplest option consistent with them and note the decision. Larger decisions belong to the user: collect them with recommendations, ask together, and continue on independent work.
- If a review returns the same item for a third time, ask a new subagent on Opus that did not work on it to investigate the cause from scratch, without relying on earlier attempts. Continue through the fifth return; then stop and report the reason for each return.
- Product, visual and behavior decisions still belong to the user, except for the small, easily reversible details above.
- In the final report, include a section titled **O que decidi sozinho**, with one line per decision and its reason.
