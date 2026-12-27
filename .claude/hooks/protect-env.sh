#!/usr/bin/env bash
# PreToolUse hook: blocks Claude from editing any file named .env.
# Covers the file-editing tools (Edit, Write, MultiEdit, NotebookEdit) and, best effort,
# Bash commands that write to .env (redirects, tee, sed -i, cp, mv, rm, truncate...).
set -uo pipefail

input=$(cat)
tool=$(jq -r '.tool_name // ""' <<<"$input")

deny() {
  echo "Blocked: $1. .env holds the secrets and only the user edits it." >&2
  exit 2
}

case "$tool" in
  Bash)
    cmd=$(jq -r '.tool_input.command // ""' <<<"$input")
    env_file='(^|[[:space:]"'"'"'=/])\.env([[:space:]"'"'"';|&)]|$)'
    if grep -Eq "(>|>>)[[:space:]]*[^[:space:]]*\.env([[:space:]\"';|&)]|$)" <<<"$cmd" \
      || { grep -Eq "$env_file" <<<"$cmd" \
        && grep -Eq '(^|[[:space:];|&(])(tee|sed[[:space:]]+(-[a-zA-Z]*[[:space:]]+)*-i|perl[[:space:]]+-[a-zA-Z]*i|cp|mv|rm|truncate|dd|ln|install)([[:space:]]|$)' <<<"$cmd"; }; then
      deny "this command looks like it writes to .env"
    fi
    ;;
  *)
    path=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // ""' <<<"$input")
    if [ "$(basename -- "$path")" = ".env" ]; then
      deny "$tool on $path"
    fi
    ;;
esac
exit 0
