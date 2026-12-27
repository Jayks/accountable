#!/usr/bin/env bash
# Stop hook: runs `npm run check:quick` when Claude finishes a turn.
# On failure it blocks the stop once and sends the output back to Claude to fix.
# If Claude is already continuing because of this hook (stop_hook_active), it lets Claude stop,
# so it can never loop.
set -uo pipefail

input=$(cat)
if [ "$(jq -r '.stop_hook_active // false' <<<"$input")" = "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0

if output=$(npm run --silent check:quick 2>&1); then
  exit 0
fi

# Keep the end of the output, where the summary and the failures are.
reason=$(printf 'npm run check:quick failed. Fix what it found, then finish.\n\n%s' "$(tail -n 150 <<<"$output")")
jq -n --arg reason "$reason" '{decision: "block", reason: $reason}'
