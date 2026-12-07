# AGENTS.md

## Ticket policy

- storage: github

## Git policy

- branching: feature-branch
- worktrees: true
- pull-requests: required
- stacked-prs: true
- max-lines-per-pr: 400 (added lines; deletions don't count)

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `RonanPresle/hikers` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Stacked PRs

Branches, PRs, fixes after review and merges go through `gh stack`. See `docs/agents/stacked-prs.md`.

### Design

Design source (Hikers artifact, Organic design system): see `docs/agents/design.md`.

### Coding standards

Rules for writing and reviewing code: see `CODING_STANDARDS.md`.
