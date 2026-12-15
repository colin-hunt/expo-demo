#!/usr/bin/env bash
# Boots an agent-device EAS Simulator session with $BUILD_ID installed and
# waits until it is live. Shared by issue-to-pr.yml and
# prove-it.yml. Tags the session issue-$ISSUE or pr-$PR, whichever is set.
#
#   start-simulator.sh <session-name> <tag> <max-minutes>
#
# Writes out/session.txt (line 1: session id, line 2: its expo.dev page) and
# out/session-start.json with the session token redacted. Leaves
# .env.eas-simulator in the current directory for simulator:exec.
set -eo pipefail

NAME="$1"
TAG="$2"
MAX_MINUTES="$3"
mkdir -p out

# No --json: without it eas-cli writes .env.eas-simulator, which
# simulator:exec reads. --build-id installs and launches the build.
printf '# managed by eas-cli\n' > .env.eas-simulator
npx --yes eas-cli@latest simulator:start \
  --platform ios \
  --type agent-device \
  --build-id "$BUILD_ID" \
  --name "$NAME" \
  --tag "$TAG" \
  ${ISSUE:+--tag "issue-$ISSUE"} \
  ${PR:+--tag "pr-$PR"} \
  --max-duration-minutes "$MAX_MINUTES" \
  --non-interactive

# start's own readiness poll is not authoritative. Live means IN_PROGRESS with
# a remoteConfig; a terminal status means the boot failed.
LIVE=0
S=''
for i in $(seq 1 40); do
  S="$(npx --yes eas-cli@latest simulator:get --json --non-interactive 2>/dev/null || true)"
  if printf '%s' "$S" | grep -q '"status": *"IN_PROGRESS"' && printf '%s' "$S" | grep -q remoteConfig; then LIVE=1; break; fi
  if printf '%s' "$S" | grep -qE '"status": *"(STOPPED|ERRORED|FAILED)"'; then break; fi
  sleep 15
done
printf '%s' "$S" \
  | sed 's/"agentDeviceRemoteSessionToken": *"[^"]*"/"agentDeviceRemoteSessionToken": "<redacted>"/' \
  > out/session-start.json
if [ "$LIVE" != 1 ]; then
  echo "Simulator session did not become live:" >&2
  node -e 'try { const s = JSON.parse(require("fs").readFileSync("out/session-start.json", "utf8")); console.error(s.id, s.status, s.deviceRunSessionUrl) } catch { console.error("no session details") }'
  exit 1
fi

node -e '
  const s = JSON.parse(require("fs").readFileSync("out/session-start.json", "utf8"));
  console.log(s.id || "");
  console.log(s.deviceRunSessionUrl || "");
' > out/session.txt
echo "Session $(sed -n 1p out/session.txt) ($NAME): $(sed -n 2p out/session.txt)"
