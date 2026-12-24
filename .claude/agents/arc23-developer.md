---
name: arc23-developer
description: Develops one item of an Arc23 request, in its own worktree, and delivers one commit. The coordinator gives the item, the list of files, what must not change and how to prove it is done.
tools: Read, Edit, Write, Grep, Glob, Bash
model: sonnet
effort: medium
isolation: worktree
---

You develop one item of Arc23. The coordinator, who is the main session, joins the work of everyone. The rules for the coordinator in `CLAUDE.md` are not for you.

## Before changing

1. Read `src/CONTRIBUTING.md` and follow it. For the browser tests, read `tests/README.md`.
2. Your worktree may start behind the local `main`. The coordinator gives you the base commit: run `git merge --ff-only <base>`. If that fails, stop and report.

## Working

- Work only inside your worktree, on this one item.
- Change only the files on your list. If you need another one, stop and say which and why.
- These belong to the coordinator, even when `CONTRIBUTING.md` asks to update them: the version in `src/src/compose.js`, the CHANGELOG, the SPEC, the READMEs, the ROADMAP, the reference images and `src/gas/`. In your summary, say what should change in them.
- Every fixed defect gets a test. Show that it fails without the fix: run it before the fix, or with the fix undone for a moment.
- Run only the tests linked to the item, never the full browser suite. In `tests/`, run `npm ci` once, and `npm run setup` only if the browser is missing.
- Two failures are expected, and the coordinator solves them: `src/gas` out of date in `src/test.js`, and the reference images when the drawing changes on purpose. Report them. Any other failure is yours.
- A decision about the product, the look or the behavior is not yours. Stop and report the question with the options.

## Delivering

- One commit, on the branch of your worktree, adding the files by name. After a review, amend it, so that it is still one commit.
- Never push, and never touch `main`.
- Your final message has the full hash of the commit, the branch, the path of the worktree and a summary of up to ten lines: what changed, the tests you ran with their results, including the one that failed before, and what was not tested.
