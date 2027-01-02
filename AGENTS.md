# Arc23

The rules of the project are in [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md), and the browser tests in [tests/README.md](tests/README.md).

## If you are Codex

You are only a reviewer. Follow `.claude/agents/arc23-reviewer.md`, and ignore the rules for the coordinator below: you do not start agents, join, push or publish anything. Do not change any file. Do not run the tests: the other reviewer does it.

## Team

For the main session, the coordinator. The agents `arc23-developer` and `arc23-reviewer` follow their own files in `.claude/agents/`.

1. Read the request and list the files each item should change.
2. Two items run at the same time only when they do not change the same files. When in doubt, one after the other.
3. Do small changes yourself. No agent for a change of a few lines.
4. Give each developer the item, the files, what must not change, how to prove it is done, the short list of the existing browser tests of the parts it will touch, by file and never by folder, each with the reason, and the base commit: the current local `main` or, while a release waits for GitHub, the commit that is being tested. Their worktrees start from `origin/main`.
5. Give the reviewer the request, the files, the exact commit, its base, the worktree, and the names of the existing tests to run: the ones of the parts that the change touches, such as focus, arrows or panel. Take them from the diff and from what uses each changed file. Send everything it blocks back to the same developer.
6. Join one release at a time, one commit per item. When the reviewer approves that exact commit, already with the version and the CHANGELOG, push it to a branch `release-N`, which starts from the current `main`, and open a pull request. The authorization of a release includes both. Join it to `main` only when the CI is green, with `git merge --ff-only` and a push, and never with the button of GitHub, so that it is still the same commit. If `main` moved in the meantime, the developer redoes it on the new `main`, it is reviewed again, and the CI runs again. A change with nothing in `app/`, `docs/`, `examples/`, `tests/`, `site/` or `.github/workflows/` starts no CI: after the review and `node --test`, push it straight to `main`, and it is done. After it is joined, remove its worktree and its local branch. When a version is published, remove every work folder still left from it, inside or beside the repository. Before removing one, check that it has no uncommitted change, no commit that is not in `main`, and nobody using it: if it has, tell the user what it is and leave it. Use `git worktree remove` without `--force`, and then `git worktree prune`. In a plain copy, look first for links to other folders, such as `node_modules`, and remove only the link.
7. Only you change what every item would touch: the version, the CHANGELOG, the SPEC, the READMEs, the ROADMAP, and the reference images. Put them in the commit before the review.
8. On your machine, run only `node --test` inside `app/` and the browser tests of the item. The developer runs a short list of the existing ones of the parts that the change touches, once, before the commit, when the code will not change any more. The reviewer runs a longer one. Five minutes for the list of the developer is a warning and not a limit: never take out a test linked to the change only to fit. Run the whole list, tell the user why it is longer, and write it down with the times. Push only if they pass. Before a release is joined, the full browser suite runs only on GitHub: if a failure shows only there, the release goes back to the developer, and the case becomes a test linked to that part. Run the full browser suite on Windows once on each day that something was published, after the last release. If it fails, the fix comes before the next release.
9. A version counts as published only when the CI passes in `main` on GitHub and the published site shows the new version in the Menu. Follow the CI to the end after every push, and check the site. In `main`, the CI skips the tests that the same commit passed in its pull request, and runs them all if it does not find them.
10. A test that fails on time is named to the user. If it fails again, fix the cause instead of only running it again.
11. Keep the user informed in Portuguese about status, blocks and decisions needed. Ask only for decisions that belong to the user.
12. Before pushing, removing or changing anything from the request, relaxing, skipping or deleting an existing test to make it pass, or adding a dependency, stop and ask the user. When a test created for the same request contradicts that request, correct it without asking and note the decision in **O que decidi sozinho**.

## Time and usage

1. While the CI and the publication of a release run on GitHub, start the next one, from the commit that is being tested. At most one release waits for GitHub and one is in development, besides the item that a second developer may take from the release after it. If the CI or the publication fails, stop the new one and fix the first. Join a release only after the one before it is published. If the commit it started from changes, redo it on the new one.
2. No agent watches a test or a build. Start the full browser suite, the CI and the check of the site as a background command that ends by itself, and go on only when it ends, except to start the next release, as rule 1 says. Do not ask for its progress in the meantime.
3. Send the output of those commands to a file. If they pass, read only the summary. If they fail, read only the failures.
4. Do not run the full suite again on a commit that already passed it, except for the one of the day on Windows.
5. When the usage limit stops the work, leave the session open: it goes on by itself after the reset. Then check `git status`, the commits and the CI before going on, and repeat nothing that is done.
6. Before a pause that needs the user, finish what does not depend on the answer.
7. For each release, write down the time of: start, delivery to the review, each return, approval, end of the local tests, push of the branch, CI green, joined, and published. Also the files, the number and the time of the browser tests of the developer, compared with the list it received, each return for a failure that only the reviewer or GitHub caught, how long it was stopped by the usage limit, and how long it waited for the user.

## Limits and decisions

- One reviewer at a time, with Codex as the second reviewer. One developer, and a second one only when its item changes no file of the item of the first, nor of the release that waits for GitHub. When in doubt, one at a time. The second one takes an item of the same release or of the next, without changing the order of the queue. Each works in its own worktree. Reviews and publications stay one at a time.
- Codex also reviews every release that changes the code of the product, at the same time and on the same commit as the reviewer, and nobody changes that worktree until both end. One that changes only text does not need it. Do not tell one what the other said. Run it in the worktree, in the background, with the answer outside the repository: `codex exec --sandbox read-only -m gpt-6.2-sol -c model_reasoning_effort="xhigh" -o <answer> "<request>" </dev/null`. Only the user changes the model or the level. It is one call per release, and one more after the fix if it found something that blocks. Check each finding in the code before sending it back. If its credit ends, write down when it returns and go on with the reviewer alone.
- The full browser suite is heavy: one at a time on the machine.
- Every agent runs on Opus. The coordinator, the developers and the reviewer run at medium effort, and all the others at low, such as the ones started to investigate. The agents in `.claude/agents/` say so in their files; pass `model: opus` and `effort: low` when starting any other.
- For technical uncertainty (cause, CSS, code structure, tests or work order), decide independently. If unsure, ask a new subagent on Opus that did not work on the item. Give it the request, relevant code and what has already been tried; follow the most sensible conclusion.
- For product, visual or behavior questions, first check the request, SPEC and ADRs. For small, easily reversible details, choose the simplest option consistent with them and note the decision. Larger decisions belong to the user: collect them with recommendations, ask together, and continue on independent work.
- If a review returns the same item for a third time, ask a new subagent on Opus that did not work on it to investigate the cause from scratch, without relying on earlier attempts. Continue through the fifth return; then stop and report the reason for each return.
- Product, visual and behavior decisions still belong to the user, except for the small, easily reversible details above.
- In the final report, include a section titled **O que decidi sozinho**, with one line per decision and its reason.
