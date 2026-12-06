#!/bin/bash
# Dependent PRs go through `gh stack` (docs/agents/stacked-prs.md): block PRs chained by hand onto another branch.
COMMAND=$(jq -r '.tool_input.command // ""')

if echo "$COMMAND" | grep -qE 'gh pr (create|edit)\b' \
  && echo "$COMMAND" | grep -qE '(--base|-B)[ =]+' \
  && ! echo "$COMMAND" | grep -qE '(--base|-B)[ =]+["'"'"']?main\b'; then
  echo "BLOCKED: chain dependent PRs with gh stack (add/submit/link), not gh pr --base. See docs/agents/stacked-prs.md." >&2
  exit 2
fi
exit 0
