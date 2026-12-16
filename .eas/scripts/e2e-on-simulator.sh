#!/usr/bin/env bash
# Runs the packing journey on its own Expo Simulators session with agent-device, and
# keeps a screen recording, a final screenshot and logs in out/.
#
#   e2e-on-simulator.sh maestro   the Maestro YAML, through agent-device's Maestro support
#   e2e-on-simulator.sh ad        the native agent-device .ad script
#
# Needs BUILD_ID (an iOS simulator build) and PR. Sets step outputs `status`
# (pass, fail or blocked), `test_ms`, `how` and `session`, and writes the exit code to
# out/exit-code. It exits 0 itself, so the results always reach the summary.
set -uo pipefail

MODE="$1"
APP_ID="lol.cloin.expodemo.preview"
AGENT_DEVICE_VERSION="0.22.5"
SESSION="e2e-$MODE"
EAS() { npx --yes eas-cli@latest "$@"; }
AD() { EAS simulator:exec agent-device "$@" --platform ios --session "$SESSION"; }
mkdir -p out

case "$MODE" in
  maestro)
    FLOW=e2e/packing-journey.yaml
    LABEL="Maestro YAML"
    MISSING_PLUGIN="requires @agent-device/maestro"
    ;;
  ad)
    FLOW=e2e/packing-journey.ad
    LABEL=".ad script"
    MISSING_PLUGIN="requires @agent-device/replay"
    ;;
  *) echo "usage: $0 maestro|ad" >&2; exit 2 ;;
esac

report() {
  set-output status "$1"
  set-output test_ms "$2"
  set-output how "$3"
  set-output session "$(sed -n 2p out/session.txt 2>/dev/null)"
  echo "$4" > out/exit-code
}

stop_session() {
  local id
  id="$(sed -n 1p out/session.txt 2>/dev/null)"
  for attempt in 1 2; do
    EAS simulator:stop ${id:+--id "$id"} --non-interactive && return
  done
  echo "Warning: could not stop simulator session ${id:-?}; it stops at its time limit." >&2
}
trap stop_session EXIT

npm install --global --silent "agent-device@$AGENT_DEVICE_VERSION"
agent-device plugins add @agent-device/replay
[ "$MODE" = maestro ] && agent-device plugins add @agent-device/maestro

if ! bash .eas/scripts/start-simulator.sh "PR #$PR e2e: $LABEL" e2e 25; then
  report fail 0 "simulator did not start" 1
  exit 0
fi

AD open "$APP_ID"
AD record start recording.mp4 --hide-touches

ms() { date +%s%3N; }
START=$(ms)
if [ "$MODE" = maestro ]; then
  HOW="agent-device replay --maestro"
  AD replay "$FLOW" --maestro --timeout 420000 > out/test.log 2>&1
else
  HOW="agent-device replay"
  AD replay "$FLOW" --timeout 420000 > out/test.log 2>&1
fi
CODE=$?

if [ "$CODE" != 0 ] && grep -q "$MISSING_PLUGIN" out/test.log; then
  if [ "$MODE" = ad ]; then
    HOW="agent-device, one command per line (the session host refused replay)"
    START=$(ms)
    EAS simulator:exec bash .eas/scripts/run-ad-lines.sh "$FLOW" --session "$SESSION" > out/test.log 2>&1
    CODE=$?
  else
    HOW="blocked: the Expo Simulators host has no @agent-device/maestro plugin"
    CODE=blocked
  fi
fi
TOOK=$(( $(ms) - START ))
cat out/test.log

AD screenshot out/final.png
AD record stop
mv recording.mp4 out/recording.mp4 2>/dev/null
EAS simulator:logs --limit 1000 --non-interactive > out/app.log
AD close

case "$CODE" in
  0) report pass "$TOOK" "$HOW" 0 ;;
  blocked) report blocked 0 "$HOW" 0 ;;
  *) report fail "$TOOK" "$HOW" 1 ;;
esac
echo "$LABEL: code $CODE in ${TOOK} ms ($HOW), session $(sed -n 2p out/session.txt)"
