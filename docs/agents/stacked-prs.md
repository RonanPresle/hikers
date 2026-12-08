# Stacked PRs: `gh stack`

Every chain of dependent PRs is a **stack** on GitHub, managed with the `gh stack` extension (`gh extension install github/gh-stack`). A chain of PRs that only point at each other's branches is not a stack: GitHub cannot merge it as a unit.

## Shape

- **One stack per parent issue.** Each ticket from `/to-tickets` gets one branch, bottom to top in blocked-by order. A standalone change is a one-branch stack.
- **One worktree per stack**, not per PR. Move between layers inside it with `gh stack up` / `down` / `switch`; `gh stack rebase` needs every branch of the stack free to move.
- Each PR stays under `max-lines-per-pr` from `AGENTS.md`: measure it with the insertions of `git diff --shortstat` against the layer below. When a layer is full, the next change goes in a new layer.
- **Each layer keeps `main` green on its own.** The e2e suite runs in CD after every merge to `main`, so a layer that changes markup the e2e targets (roles, names, labels, routes) updates the e2e in the same layer.

## Workflow

1. **Start**: `git worktree add -b <branch> ../hikers-worktrees/<slug> origin/main`, then `gh stack init <branch>` inside it, which adopts the branch. `gh stack init` fails on a detached HEAD, such as a worktree checked out at `origin/main`.
2. **Add a layer** for the next ticket: `gh stack add <branch>` on top of the current stack. Create stack branches only through `gh stack init` / `add`.
3. **Publish**: `gh stack submit --auto --open` pushes every branch, opens the missing PRs with the right bases and links them into the stack. The PRs open as drafts (`submit` has no `--draft` flag): run `gh pr ready <pr>` once the body is written. A layer with several commits gets its branch name as title: fix it with `gh pr edit <pr> --title`. Then write each PR body with `/pr`.
   - **Screenshots** of a UI change go in the PR body as GitHub attachments: reference each file in the body (`![Add trail dialog](./141-add-trail.png)`) and run `gh pr edit <pr> --body-file <body.md> --attach ./141-add-trail.png`. gh uploads the file and rewrites the reference. Keep the images out of the repo and its branches.
4. **Fix after review**: commit on the affected layer, then `gh stack rebase` and `gh stack push`. When that layer is already at the size limit, put the fix in a new layer with `gh stack add`, so it stays part of the stack.
5. **Adopt existing PRs** that were chained by hand: `gh stack link <pr> <pr> ...`, bottom to top.
6. **Stay current** after `main` moves or a lower layer merges: `gh stack sync`.

## Review

`/code-review` reviews the whole stack against its base (`main`), not one layer at a time.

## Merge

Merge only when the user asks, with merge commits (`--merge`), the repo's method:

- **Whole stack, or everything up to one PR**: `gh stack merge <stack-or-pr> --merge`, an atomic merge into `main`.
- **A single PR** of the stack is also allowed (`gh pr merge <pr> --merge`, usually the bottom one). Then run `gh stack sync` so the layers above it rebase onto the new `main`.
