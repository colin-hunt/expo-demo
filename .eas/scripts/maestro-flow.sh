#!/usr/bin/env bash
# Runs one Maestro flow on its own Expo Simulators session through agent-device's
# Maestro support, and keeps a screen recording, a final screenshot and logs in out/.
#
#   maestro-flow.sh <flow name>     e.g. maestro-flow.sh beach-trip
#
# Needs BUILD_ID (an iOS simulator build), PR and WORKFLOW_URL. Sets the step output
# `row`, the flow's row in the PR comment, and writes the flow's exit code to
# out/exit-code. It exits 0 itself, so the row always reaches the comment.
set -uo pipefail

FLOW="$1"
APP_ID="${APP_ID:-lol.cloin.expodemo.preview}"
AD() { npx --yes eas-cli@latest simulator:exec npx --yes agent-device@latest "$@" --session "$FLOW"; }
mkdir -p out
npx --yes agent-device@latest plugins add @agent-device/maestro

row() { set-output row "| \`$FLOW\` | $1 | $2 | $3 | [recording, screenshot, logs]($WORKFLOW_URL) |"; }

stop_session() {
  local id
  id="$(sed -n 1p out/session.txt 2>/dev/null)"
  for attempt in 1 2; do
    npx --yes eas-cli@latest simulator:stop ${id:+--id "$id"} --non-interactive && return
  done
  echo "Warning: could not stop simulator session ${id:-?}; it stops at its 20-minute limit." >&2
}
trap stop_session EXIT

if ! bash .eas/scripts/start-simulator.sh "PR #$PR Maestro: $FLOW" maestro 20; then
  row '⚠️ simulator did not start' '–' '–'
  echo 1 > out/exit-code
  exit 0
fi
SESSION_URL="$(sed -n 2p out/session.txt)"

AD open "$APP_ID" --platform ios
AD record start recording.mp4 --hide-touches

START=$(date +%s)
AD replay ".maestro/$FLOW.yaml" --maestro --platform ios 2>&1 | tee out/flow.log
CODE=${PIPESTATUS[0]}
TOOK=$(( $(date +%s) - START ))

AD screenshot out/final.png
AD record stop --hide-touches
mv recording.mp4 out/recording.mp4
npx --yes eas-cli@latest simulator:logs --limit 1000 --non-interactive > out/app.log
AD close

MISSING=''
for f in final.png recording.mp4 app.log; do [ -s "out/$f" ] || MISSING="$MISSING $f"; done
NOTE="${MISSING:+ (missing:$MISSING)}"

if [ "$CODE" = 0 ]; then RESULT='✅ pass'; else RESULT='❌ fail'; fi
row "$RESULT$NOTE" "${TOOK} s" "[session page]($SESSION_URL)"
echo "$FLOW: $RESULT in ${TOOK}s$NOTE, session $SESSION_URL"
echo "$CODE" > out/exit-code
