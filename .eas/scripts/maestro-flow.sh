#!/usr/bin/env bash
# Runs one Maestro flow on its own Expo Simulators session through agent-device's
# Maestro support, with a screen recording, a final screenshot and logs in out/.
#
#   maestro-flow.sh <flow name>     e.g. maestro-flow.sh beach-trip
#
# Needs BUILD_ID (an iOS simulator build) and PR. Sets the step outputs result
# (pass or fail), seconds and session_url, and exits non-zero when the flow fails.
set -uo pipefail

FLOW="$1"
APP_ID="${APP_ID:-lol.cloin.expodemo.preview}"
AD() { npx --yes eas-cli@latest simulator:exec npx --yes agent-device@latest "$@" --session "$FLOW"; }
mkdir -p out

trap 'npx --yes eas-cli@latest simulator:stop --non-interactive >/dev/null 2>&1' EXIT
bash .eas/scripts/start-simulator.sh "PR #$PR Maestro: $FLOW" maestro 20 || exit 1
SESSION_URL="$(sed -n 2p out/session.txt)"
set-output session_url "$SESSION_URL"

AD open "$APP_ID" --platform ios
AD record start recording.mp4 --hide-touches

START=$(date +%s)
AD replay ".maestro/$FLOW.yaml" --maestro --platform ios 2>&1 | tee out/flow.log
CODE=${PIPESTATUS[0]}
SECONDS_TAKEN=$(( $(date +%s) - START ))

AD screenshot out/final.png
AD record stop --hide-touches
mv recording.mp4 out/recording.mp4 2>/dev/null
npx --yes eas-cli@latest simulator:logs --limit 1000 --non-interactive > out/app.log 2>&1
AD close

if [ "$CODE" = 0 ]; then RESULT=pass; else RESULT=fail; fi
echo "$FLOW: $RESULT in ${SECONDS_TAKEN}s, session $SESSION_URL"
set-output result "$RESULT"
set-output seconds "$SECONDS_TAKEN"
exit "$CODE"
