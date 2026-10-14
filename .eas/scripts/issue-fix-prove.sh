#!/usr/bin/env bash
# The red-fix-green step of issue-fix.yml: starts Metro over a tunnel on the
# reproduced tree, then runs Claude Code on prompts/issue-fix.md against the
# live session. Run from the repository root, with this run's tools copied to
# /tmp/agent (the tree is on the reproduced commit, not the workflow's).
#
# Metro lives in this script, not a step of its own: a background process does
# not outlive the step that started it. Writes out/result.json itself only when
# Metro fails; otherwise the agent writes it.
set -eo pipefail

export OUT_DIR="$PWD/out"
export BUNDLE_ID="$(sed -n 1p out/ids.txt)" APP_SCHEME="$(sed -n 2p out/ids.txt)"
export SESSION_ID="$(sed -n 1p out/session.txt)" SESSION_URL="$(sed -n 2p out/session.txt)"
export SESSION_NAME="Fix for issue $ISSUE"
export BUILD_REUSED="$(cat out/build-reused.txt)"
export ISSUE REPRO_SHA GITHUB_REPO BUILD_ID WORKFLOW_URL

# The tunnel's @expo/ws-tunnel needs ws 8 as a peer, but the ws npm hoists is
# Metro's 7, which has no `WebSocket` export ("s.WebSocket is not a
# constructor"). Give the tunnel its own copy.
TUNNEL_PKG="$(node -p 'require.resolve("@expo/ws-tunnel/package.json")' 2>/dev/null || true)"
TUNNEL_DIR="$(dirname "${TUNNEL_PKG:-.}")"
if [ -n "$TUNNEL_PKG" ] && [ "$(node -p "typeof require(require.resolve('ws', { paths: ['$TUNNEL_DIR'] })).WebSocket" 2>/dev/null || true)" != function ]; then
  mkdir -p "$TUNNEL_DIR/node_modules/ws"
  TARBALL="$(npm pack ws@8 --silent --pack-destination "$OUT_DIR")"
  tar -xzf "$OUT_DIR/$TARBALL" -C "$TUNNEL_DIR/node_modules/ws" --strip-components=1
  rm "$OUT_DIR/$TARBALL"
fi

# CI is unset because Metro turns its file watcher off under CI, and without
# the watcher the relaunch after the fix would load the unfixed bundle. Port
# 8082 so nothing on the runner's 8081 is ever mistaken for it.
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
    // Tunnel v2 prints "Waiting on <scheme>://<host>.on.expo.app"; the same
    // host serves the manifest over https.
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
# so the publish step still labels the issue.
set +e
env -u GH_TOKEN timeout 50m claude -p \
  --model opus \
  --effort high \
  --dangerously-skip-permissions \
  --output-format text \
  < /tmp/agent/issue-fix.md \
  | tee "$OUT_DIR/agent.log"
echo "claude exited $?"
exit 0
