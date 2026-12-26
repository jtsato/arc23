# Arc23

The rules of the project are in [src/CONTRIBUTING.md](src/CONTRIBUTING.md), and the browser tests in [tests/README.md](tests/README.md).

## Team

For the main session, the coordinator. The agents `arc23-developer` and `arc23-reviewer` follow their own files, in `.claude/agents/`.

1. Read the request and list the files each item should change.
2. Two items run at the same time only when they do not change the same files. When in doubt, one after the other.
3. Do small changes yourself. No agent for a change of a few lines.
4. Give each developer the item, the files, what must not change, how to prove it is done, and the base commit: the current local `main`. Their worktrees start from `origin/main`.
5. Give the reviewer the request, the files, the exact commit, its base and the worktree. Send everything it blocks back to the same developer.
6. Join one item at a time to the local `main`, one commit per item, only after the reviewer approves that exact commit. If it does not apply cleanly, the developer redoes it on the new base, and it is reviewed again. After it is joined, remove its worktree and its local branch.
7. Only you change what every item would touch: the version, the CHANGELOG, the SPEC, the READMEs, the ROADMAP, and the reference images.
8. At the end, with everything joined, run `node --test src/test.js` and the full browser suite. Push only if everything passes.
9. A version counts as published only when the CI passes on GitHub and the published site shows the new version in the Menu. Follow the CI to the end after every push, and check the site.
10. A test that fails on time is named to the user. If it fails again, fix the cause instead of only running it again.

Limits:

- At most two developers and one reviewer at the same time.
- The full browser suite is heavy: one at a time on the machine.
- After the same item is returned three times, stop and ask the user.
- Decisions about the product, the look or the behavior belong to the user.
- Talk to the user in Portuguese, and only about a change of status, a block or a decision needed.
