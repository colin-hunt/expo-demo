#!/usr/bin/env bash
# The factory agent's commands in its sandbox (prompts/work.md). Run from the
# repository root. Writes to /tmp/factory.
#
#   setup   baseline commit, npm ci, dev client ids, native fingerprint
#   metro   Metro over a tunnel; prints OPEN_URL= and keeps running
#   reload  reloads the app on Metro and waits for a fresh bundle
#   native  the fingerprint again, compared with setup's
#   pack    /tmp/factory/factory-out.json: the outputs and the change as a patch
set -eo pipefail

OUT=/tmp/factory
# The anonymous tunnel serves only Metro's default port.
PORT=8081
export APP_VARIANT=development
mkdir -p "$OUT"

fingerprint() {
  npx @expo/fingerprint fingerprint:generate --platform ios 2>/dev/null \
    | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).hash)'
}

bundles() { grep -c 'Bundled' "$OUT/metro.log" 2>/dev/null || true; }

case "$1" in
  setup)
    # The archive may come without history; pack diffs against this commit.
    if ! git rev-parse --verify --quiet HEAD >/dev/null; then
      git init --quiet
      git add -A
      git -c user.name=factory -c user.email=factory@localhost commit --quiet -m base
    fi
    git rev-parse HEAD > "$OUT/base"
    npm ci --no-audit --no-fund
    npx expo config --type public --json > "$OUT/config.json"
    node -e '
      const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      console.log(`BUNDLE_ID=${c.ios.bundleIdentifier}`);
      console.log(`SLUG=${c.slug}`);
    ' "$OUT/config.json" | tee "$OUT/ids.env"
    fingerprint > "$OUT/fingerprint"
    echo "FINGERPRINT=$(cat "$OUT/fingerprint")"
    ;;

  metro)
    # The tunnel's @expo/ws-tunnel needs ws 8 as a peer, but npm hoists Metro's
    # ws 7, which has no `WebSocket` export. Give the tunnel its own copy.
    TUNNEL_PKG="$(node -p 'require.resolve("@expo/ws-tunnel/package.json")' 2>/dev/null || true)"
    TUNNEL_DIR="$(dirname "${TUNNEL_PKG:-.}")"
    if [ -n "$TUNNEL_PKG" ] && [ "$(node -p "typeof require(require.resolve('ws', { paths: ['$TUNNEL_DIR'] })).WebSocket" 2>/dev/null || true)" != function ]; then
      mkdir -p "$TUNNEL_DIR/node_modules/ws"
      TARBALL="$(npm pack ws@8 --silent --pack-destination "$OUT")"
      tar -xzf "$OUT/$TARBALL" -C "$TUNNEL_DIR/node_modules/ws" --strip-components=1
      rm "$OUT/$TARBALL"
    fi

    # CI is unset because Metro turns its file watcher off under CI, and
    # without the watcher a reload after the change would load the old bundle.
    # The sandbox has no Expo login, so the account-signed tunnel fails;
    # EXPO_FORCE_WEBCONTAINER_ENV selects the anonymous one.
    env -u CI EXPO_FORCE_WEBCONTAINER_ENV=1 EXPO_UNSTABLE_TUNNEL_V2=1 \
      npx expo start --tunnel --port "$PORT" > "$OUT/metro.log" 2>&1 &
    METRO_PID=$!

    URL=''
    for i in $(seq 1 60); do
      URL="$(node -e '
        const log = require("fs").readFileSync(process.argv[1], "utf8");
        const skip = /^(localhost|127\.0\.0\.1|expo\.dev|expo\.fyi|docs\.expo\.dev)$/;
        for (const m of log.matchAll(/https?(?::|%3A)(?:\/\/|%2F%2F)[A-Za-z0-9.%-]+/g)) {
          let url;
          try { url = new URL(decodeURIComponent(m[0])); } catch { continue; }
          if (!skip.test(url.hostname)) { process.stdout.write(url.origin); process.exit(0); }
        }
      ' "$OUT/metro.log" 2>/dev/null || true)"
      [ -n "$URL" ] && break
      kill -0 "$METRO_PID" 2>/dev/null || break
      sleep 3
    done
    if [ -z "$URL" ]; then
      echo "Metro did not print a tunnel URL:" >&2
      tail -50 "$OUT/metro.log" >&2
      kill "$METRO_PID" 2>/dev/null || true
      exit 1
    fi
    SLUG="$(sed -n 's/^SLUG=//p' "$OUT/ids.env")"
    echo "OPEN_URL=exp+$SLUG://expo-development-client/?url=$(node -p 'encodeURIComponent(process.argv[1])' "$URL")"
    wait "$METRO_PID"
    ;;

  reload)
    # Metro's message socket accepts a reload broadcast from a local client.
    BEFORE="$(bundles)"
    node -e '
      const WebSocket = require("ws");
      const ws = new WebSocket(`ws://127.0.0.1:${process.argv[1]}/message`);
      ws.on("open", () => { ws.send(JSON.stringify({ version: 2, method: "reload" })); setTimeout(() => process.exit(0), 500); });
      ws.on("error", (e) => { console.error(e.message); process.exit(1); });
    ' "$PORT"
    for i in $(seq 1 30); do
      if [ "$(bundles)" -gt "$BEFORE" ]; then echo "Reloaded: a fresh bundle was served."; exit 0; fi
      sleep 2
    done
    echo "No fresh bundle within 60 seconds of the reload." >&2
    exit 1
    ;;

  native)
    NOW="$(fingerprint)"
    if [ "$NOW" = "$(cat "$OUT/fingerprint")" ]; then echo "Native layer unchanged ($NOW)."
    else echo "Native layer moved: $(cat "$OUT/fingerprint") -> $NOW"; fi
    ;;

  pack)
    node .eas/scripts/factory.mjs pack "$OUT" "$(cat "$OUT/base")" > "$OUT/factory-out.json"
    echo "Wrote $OUT/factory-out.json ($(wc -c < "$OUT/factory-out.json") bytes)."
    ;;

  *)
    echo "Usage: sandbox.sh setup|metro|reload|native|pack" >&2
    exit 2
    ;;
esac
