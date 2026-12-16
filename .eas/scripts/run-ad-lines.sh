#!/usr/bin/env bash
# Runs an .ad script one line at a time as plain agent-device commands, for a daemon
# that refuses `replay` because it lacks the @agent-device/replay plugin.
#
#   run-ad-lines.sh <script.ad> [extra agent-device flags…]
set -uo pipefail

SCRIPT="$1"
shift
n=0
while IFS= read -r line || [ -n "$line" ]; do
  n=$((n + 1))
  case "$line" in '' | '#'* | context*) continue ;; esac
  if ! out="$(eval "agent-device $line --platform ios $*" 2>&1)"; then
    printf '✗ line %d: %s\n%s\n' "$n" "$line" "$out"
    exit 1
  fi
  printf '✓ line %d: %s\n' "$n" "$line"
done < "$SCRIPT"
