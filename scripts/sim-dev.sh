#!/usr/bin/env bash
# Runs the app from local Metro on an Expo Simulators iOS session.
#
#   scripts/sim-dev.sh [--public-link]
#
# Metro starts with a tunnel, the session starts with the latest development
# simulator build and opens the dev client at the tunnel, and Ctrl+C stops both.
# --public-link prints a link that lets anyone who has it control the simulator.
set -euo pipefail
cd "$(dirname "$0")/.."

START_FLAGS=()
for arg in "$@"; do
  case "$arg" in
    --public-link) START_FLAGS+=(--public-link) ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

eas() { npx --yes eas-cli@latest "$@" --non-interactive; }
json() { node -e 'const v=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(eval(process.argv[1])??"")' "$1"; }

PORT="${PORT:-8081}"
while lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT + 1)); done

SCHEME="$(APP_VARIANT=development npx expo config --json --type public | json 'v.scheme')"
FINGERPRINT="$(APP_VARIANT=development npx expo-updates fingerprint:generate --platform ios | json 'v.hash')"
BUILDS=(build:list --platform ios --build-profile development-simulator --status finished --limit 1 --json)
BUILD_ID="$(eas "${BUILDS[@]}" --fingerprint-hash "$FINGERPRINT" | json 'v[0]?.id')"
if [ -z "$BUILD_ID" ]; then
  BUILD_ID="$(eas "${BUILDS[@]}" | json 'v[0]?.id')"
  echo "No development-simulator build matches this native code ($FINGERPRINT)." >&2
  echo "Using the latest one, $BUILD_ID. Run: npx eas-cli build -p ios --profile development-simulator" >&2
fi
[ -n "$BUILD_ID" ] || { echo "No finished development-simulator build." >&2; exit 1; }
echo "Metro on port $PORT, build $BUILD_ID"

# Whoever creates $STATE/claim first decides: the starter allocates a session,
# or the shutdown stops the starter before it can.
STATE="$(mktemp -d)"

start_session() {
  local host='' deadline=$((SECONDS + 120))
  while [ -z "$host" ] && [ $SECONDS -lt $deadline ] && [ ! -d "$STATE/claim" ]; do
    host="$(curl -sf -m 5 -H 'expo-platform: ios' "localhost:$PORT/" | json 'v.extra.expoClient.hostUri' 2>/dev/null || true)"
    if [[ "$host" == localhost* ]] || ! curl -sf -m 5 -o /dev/null -H 'expo-platform: ios' "https://$host/"; then
      host=''
      sleep 2
    fi
  done
  mkdir "$STATE/claim" 2>/dev/null || return 0
  [ -n "$host" ] || { echo "The Metro tunnel did not answer within 2 minutes. Press Ctrl+C." >&2; return 1; }

  eas simulator:start --platform ios --json \
    --name "Live dev: Baggins" \
    --build-id "$BUILD_ID" \
    --launch-arg=-EXDevMenuIsOnboardingFinished --launch-arg=1 \
    --launch-arg=-EXDevMenuShowsAtLaunch --launch-arg=0 \
    --launch-arg=-EXDevMenuShowFloatingActionButton --launch-arg=0 \
    --open-url "$SCHEME://expo-development-client/?url=https://$host" \
    ${START_FLAGS[@]+"${START_FLAGS[@]}"} > "$STATE/session.json" \
    || { echo "The simulator session did not start. Press Ctrl+C." >&2; return 1; }
  echo
  echo "Simulator: $(json 'v.remoteConfig?.webPreviewUrl || v.deviceRunSessionUrl' < "$STATE/session.json")"
  echo
}

shutdown() {
  local status=$? id=''
  trap '' INT HUP TERM
  if ! mkdir "$STATE/claim" 2>/dev/null && kill -0 "$STARTER" 2>/dev/null; then
    echo "Waiting for the simulator session to start, to stop it"
  fi
  wait "$STARTER" 2>/dev/null || status=1
  [ -s "$STATE/session.json" ] && id="$(json 'v.id' < "$STATE/session.json")"
  rm -rf "$STATE"
  if [ -n "$id" ] && ! eas simulator:stop --id "$id" >/dev/null; then
    echo "Could not stop simulator session $id. Run: npx eas-cli simulator:stop --id $id" >&2
    status=1
  fi
  exit "$status"
}

# Job control puts Metro alone in the terminal's foreground group, so Ctrl+C
# reaches Metro and never interrupts eas-cli while it creates the session.
set -m
start_session < /dev/null &
STARTER=$!
trap shutdown EXIT
trap 'exit 129' HUP TERM

METRO_STATUS=0
npx expo start --tunnel --port "$PORT" || METRO_STATUS=$?
[ "$METRO_STATUS" = 130 ] && METRO_STATUS=0
exit "$METRO_STATUS"
