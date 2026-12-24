# AGENTS.md

## Ticket policy

- storage: github

## Git policy

- branching: feature-branch
- worktrees: true
- pull-requests: required

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `RonanPresle/hikers` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Design

Design source (Hikers artifact, Organic design system): see `docs/agents/design.md`.

### E2E on a preview

Never merge with `preview e2e` red or pending, and read its results only as described in `docs/agents/e2e-preview.md`.

### Coding standards

Rules for writing and reviewing code: see `CODING_STANDARDS.md`.
