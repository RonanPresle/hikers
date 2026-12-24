# E2E on a preview

Every push to a PR, drafts included, deploys `pr-<n>-hikers` and runs the Playwright suite on it (`.github/workflows/preview.yml`). The check is named `preview e2e`.

## The rule

Never merge while `preview e2e` is red or pending. GitHub doesn't enforce it: it is on you. It is skipped, which counts as passing, only for docs-only (`docs/**`, `.claude/**`, `*.md`), Dependabot and fork PRs.

## Reading results

Use only these, from the run. You have no AWS access, and you don't run Playwright locally against a preview.

```sh
gh pr checks <n>                                  # state of `preview e2e` and the run's URL
gh run view <run-id> --log-failed                 # why a job failed
gh run download <run-id> -n e2e-pr-<n>-report     # Playwright report (no traces), uploaded when e2e fails
```

If `preview e2e` failed with "The preview was not deployed", read the failed `preview / ...` jobs.

## Rerunning

Push a commit, or run `gh run rerun <run-id>` to redeploy and test again. `--failed` only works for a day after the deploy: the stack outputs it reads expire.

## Test data

Previews aren't seeded: each test creates the data it needs and removes it (`CODING_STANDARDS.md` §7).

## Lifetime

A preview lives until its PR closes (`preview-destroy.yml`). `preview-sweep.yml` removes leftovers daily from `main`. Its URL, for people, is the `preview` deployment on the PR.
