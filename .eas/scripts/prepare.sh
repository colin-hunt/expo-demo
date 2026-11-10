#!/usr/bin/env bash
# The work job's setup: the branch, the tools in /tmp/agent, the issue thread
# and the device ids in out/. Env: ISSUE, BRANCH, COMMENT_ID, WORKFLOW_URL,
# MATCHED_BUILD (non-empty when a dev client matched the fingerprint).
set -eo pipefail
mkdir -p /tmp/agent out/proof
cp .eas/scripts/* prompts/work.md /tmp/agent/
git switch --quiet -c "$BRANCH"
git config user.name "Baggins factory"
git config user.email "factory@users.noreply.github.com"
printf 'out/\n.env.eas-simulator\n' >> .git/info/exclude
npm ci --no-audit --no-fund
npm install -g @anthropic-ai/claude-code >/dev/null
printf '%s\n' "$COMMENT_ID" > out/comment-id.txt
printf '%s\n' "$WORKFLOW_URL" > out/run-url.txt
if [ -n "$MATCHED_BUILD" ]; then echo true; else echo false; fi > out/build-reused.txt
node /tmp/agent/factory.mjs context "$ISSUE" out
node /tmp/agent/factory.mjs repo > out/repo.json
npx expo config --type public --json | node -e '
  const c = JSON.parse(require("fs").readFileSync(0, "utf8"));
  console.log(c.ios.bundleIdentifier);
  console.log([].concat(c.scheme)[0]);
' > out/ids.txt
