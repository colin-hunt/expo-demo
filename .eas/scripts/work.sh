#!/usr/bin/env bash
# The agent step of issue-to-pr.yml: Metro over a tunnel on the working branch, then
# Claude Code on prompts/work.md against the live simulator session. Run from
# the repository root with this run's tools copied to /tmp/agent.
#
# Metro lives here, not in a step of its own: a background process does not
# outlive the step that started it. Writes out/result.json only when Metro
# fails; otherwise the agent writes it.
set -eo pipefail

export OUT_DIR="$PWD/out"
export BUNDLE_ID="$(sed -n 1p out/ids.txt)" APP_SCHEME="$(sed -n 2p out/ids.txt)"
export SESSION_ID="$(sed -n 1p out/session.txt)" SESSION_URL="$(sed -n 2p out/session.txt)"
export SESSION_NAME="Issue $ISSUE"
export BUILD_REUSED="$(cat out/build-reused.txt)"
export ISSUE KIND GITHUB_REPO BUILD_ID WORKFLOW_URL BASE_SHA

# The tunnel's @expo/ws-tunnel needs ws 8 as a peer, but npm hoists Metro's
# ws 7, which has no `WebSocket` export. Give the tunnel its own copy.
TUNNEL_PKG="$(node -p 'require.resolve("@expo/ws-tunnel/package.json")' 2>/dev/null || true)"
TUNNEL_DIR="$(dirname "${TUNNEL_PKG:-.}")"
if [ -n "$TUNNEL_PKG" ] && [ "$(node -p "typeof require(require.resolve('ws', { paths: ['$TUNNEL_DIR'] })).WebSocket" 2>/dev/null || true)" != function ]; then
  mkdir -p "$TUNNEL_DIR/node_modules/ws"
  TARBALL="$(npm pack ws@8 --silent --pack-destination "$OUT_DIR")"
  tar -xzf "$OUT_DIR/$TARBALL" -C "$TUNNEL_DIR/node_modules/ws" --strip-components=1
  rm "$OUT_DIR/$TARBALL"
fi

# CI is unset because Metro turns its file watcher off under CI, and without
# the watcher a relaunch after the change would load the old bundle.
env -u CI EXPO_UNSTABLE_TUNNEL_V2=1 npx expo start --tunnel --port 8082 > out/metro.log 2>&1 &
METRO_PID=$!
# A tunnel left open is a public URL to the working tree.
trap 'kill "$METRO_PID" 2>/dev/null || true' EXIT

MANIFEST_URL=''
for i in $(seq 1 60); do
  MANIFEST_URL="$(node -e '
    const log = require("fs").readFileSync("out/metro.log", "utf8");
    for (const m of log.matchAll(/https?(?::|%3A)(?:\/\/|%2F%2F)[A-Za-z0-9.%-]+/g)) {
      const url = decodeURIComponent(m[0]);
      if (!/localhost|127\.0\.0\.1|expo\.dev|expo\.fyi|docs\./.test(url)) { process.stdout.write(url); process.exit(0); }
    }
    const host = log.match(/:\/\/([a-z0-9-]+\.on\.expo\.app)/)?.[1];
    if (host) process.stdout.write(`https://${host}`);
  ' 2>/dev/null || true)"
  [ -n "$MANIFEST_URL" ] && break
  kill -0 "$METRO_PID" 2>/dev/null || break
  sleep 3
done
if [ -z "$MANIFEST_URL" ]; then
  echo "Metro did not print a tunnel URL:" >&2
  tail -50 out/metro.log >&2
  printf '{"status":"tooling","reason":"Metro tunnel did not start"}\n' > out/result.json
  exit 0
fi
export MANIFEST_URL METRO_LOG="$OUT_DIR/metro.log"

# Claude never gets the GitHub token. A failure is recorded, not propagated,
# so publish.sh still swaps the labels.
set +e
env -u GH_TOKEN timeout 50m claude -p \
  --model opus \
  --effort high \
  --dangerously-skip-permissions \
  --output-format text \
  < /tmp/agent/work.md \
  | tee "$OUT_DIR/agent.log"
echo "claude exited $?"
exit 0
