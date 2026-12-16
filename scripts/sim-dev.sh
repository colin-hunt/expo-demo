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

PUBLIC_LINK=''
for arg in "$@"; do
  case "$arg" in
    --public-link) PUBLIC_LINK='--public-link' ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

eas() { npx --yes eas-cli@latest "$@" --non-interactive; }
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const v=JSON.parse(s);console.log(eval(process.argv[1])??"")})' "$1"; }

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

SESSION_ID=''
stop_session() {
  [ -n "$SESSION_ID" ] || return 0
  eas simulator:stop --id "$SESSION_ID" >/dev/null || true
  printf '# managed by eas-cli\n' > .env.eas-simulator
}
trap stop_session EXIT

start_session() {
  trap '' INT
  local host='' i
  for i in $(seq 1 60); do
    host="$(curl -sf -H 'expo-platform: ios' "localhost:$PORT/" | json 'v.extra.expoClient.hostUri' 2>/dev/null || true)"
    if [[ "$host" != localhost* && -n "$host" ]] && curl -sf -o /dev/null -H 'expo-platform: ios' "https://$host/"; then break; fi
    host=''
    sleep 2
  done
  [ -n "$host" ] || { echo "The Metro tunnel did not answer within 2 minutes." >&2; return 1; }

  echo starting > "$SESSION_FILE"
  local session
  session="$(eas simulator:start --platform ios --json \
    --name "Live dev: Baggins" \
    --build-id "$BUILD_ID" \
    --launch-arg=-EXDevMenuIsOnboardingFinished --launch-arg=1 \
    --launch-arg=-EXDevMenuShowsAtLaunch --launch-arg=0 \
    --launch-arg=-EXDevMenuShowFloatingActionButton --launch-arg=0 \
    --open-url "$SCHEME://expo-development-client/?url=https://$host" \
    $PUBLIC_LINK)"
  json 'v.id' <<<"$session" > "$SESSION_FILE"
  echo
  echo "Simulator: $(json 'v.remoteConfig?.webPreviewUrl || v.deviceRunSessionUrl' <<<"$session")"
  echo
}

SESSION_FILE="$(mktemp)"
start_session &
STARTER=$!

trap : INT
npx expo start --tunnel --port "$PORT" || true

if [ "$(cat "$SESSION_FILE")" = starting ]; then
  echo "Waiting for the simulator session to start, to stop it"
else
  kill "$STARTER" 2>/dev/null || true
fi
wait "$STARTER" 2>/dev/null || true
SESSION_ID="$(grep -v '^starting$' "$SESSION_FILE" || true)"
rm -f "$SESSION_FILE"
