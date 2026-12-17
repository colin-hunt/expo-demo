#!/usr/bin/env bash
# The publish job of issue-to-pr.yml, run on every path after the agent
# session. Reads the agent's factory-out artifact ($AGENT_OUT, untrusted),
# applies its patch to factory/issue-<n> at this run's commit, enforces the
# size limit on the real diff, and for a proven change: commits, pushes the
# work branch and the proof branch, and opens the PR. Then swaps the labels
# and finishes the run comment.
#
# Pushes only factory/issue-<n> and factory-proof/issue-<n>-<sha>-<run>, never with
# --force. The token goes in a header, never in a URL git might print.
set -eo pipefail

# The patch may touch .eas/, so run this run's own copy of the script.
F=/tmp/agent/factory.mjs
mkdir -p /tmp/agent out/proof
cp .eas/scripts/factory.mjs "$F"
BASE_SHA="$(git rev-parse HEAD)"
git switch --quiet -c "$BRANCH"
git config user.name "Baggins factory"
git config user.email "factory@users.noreply.github.com"
printf 'out/\n' >> .git/info/exclude
printf '%s\n' "$COMMENT_ID" > out/comment-id.txt
printf '%s\n' "$WORKFLOW_URL" > out/run-url.txt
node "$F" repo > out/repo.json

if [ -n "$AGENT_OUT" ] && [ -f "$AGENT_OUT" ]; then
  node "$F" unpack "$AGENT_OUT" out || rm -f out/result.json
else
  echo "The agent uploaded no factory-out artifact." >&2
fi

# The session the agent drove: check it is this issue's, stop it, then take
# its screenshots as proof. A session another run tagged is never stopped.
# @ref LLP 0002#rules — no proof, no PR
SESSION_ID="$( [ -f out/result.json ] && node "$F" field out/result.json session_id || true )"
PROOF_PROBLEM='the agent named no simulator session'
if [ -n "$SESSION_ID" ]; then
  # eas-cli reads the app config, which needs node_modules; this job has none,
  # and a stub with the project id is enough for simulator:*.
  EAS_DIR="$(mktemp -d)"
  node -e '
    const a = require("./app.json").expo;
    const stub = { expo: { name: a.name, slug: a.slug, owner: a.owner, extra: { eas: { projectId: a.extra.eas.projectId } } } };
    require("fs").writeFileSync(`${process.argv[1]}/app.json`, JSON.stringify(stub));
  ' "$EAS_DIR"
  printf '{"name":"stub","private":true}\n' > "$EAS_DIR/package.json"
  sim() { (cd "$EAS_DIR" && npx --yes eas-cli@latest "simulator:$1" --id "$SESSION_ID" "${@:2}" --non-interactive); }
  if ! sim get --json > /tmp/agent/session.json 2>/dev/null; then
    PROOF_PROBLEM="the run could not read simulator session $SESSION_ID"
  elif ! node "$F" own-session "$ISSUE" < /tmp/agent/session.json 2> /tmp/agent/proof-error.txt; then
    PROOF_PROBLEM="$(tail -n 1 /tmp/agent/proof-error.txt) It was left running"
  else
    sim stop >/dev/null 2>&1 || true
    if ! sim get --json > /tmp/agent/session.json 2>/dev/null; then
      PROOF_PROBLEM="the run could not read simulator session $SESSION_ID after stopping it"
    elif node "$F" proof out "$ISSUE" "$(node "$F" field out/result.json before_shot)" "$(node "$F" field out/result.json after_shot)" \
      < /tmp/agent/session.json 2> /tmp/agent/proof-error.txt; then
      PROOF_PROBLEM=''
    else
      PROOF_PROBLEM="$(tail -n 1 /tmp/agent/proof-error.txt)"
    fi
  fi
fi
[ -z "$PROOF_PROBLEM" ] || echo "No proof: $PROOF_PROBLEM" >&2

STATUS="$( [ -f out/result.json ] && node "$F" field out/result.json status || true )"
case "$STATUS" in done|question) ;; *) STATUS=tooling ;; esac
KIND="$( [ -f out/result.json ] && node "$F" field out/result.json kind || true )"
case "$KIND" in Bug|Feature) ;; *) KIND="${KIND_HINT:-Bug}" ;; esac

# A change without its before and after screenshots is not proven.
if [ "$STATUS" = done ] && [ -n "$PROOF_PROBLEM" ]; then
  STATUS=question
  cp out/change.patch out/rejected.patch 2>/dev/null || true
  {
    echo "The agent reported a proven change, but the run has no proof of it: ${PROOF_PROBLEM%.}."
    echo
    echo "No proof, no PR. The diff is \`rejected.patch\` in the run's \`work\` artifact. Add the \`ready\` label to try again."
  } > out/comment.md
fi

if [ "$STATUS" = done ] && ! git apply --whitespace=nowarn out/change.patch; then
  echo "The agent's patch does not apply to $BASE_SHA." >&2
  STATUS=tooling
fi

SESSION_URL="$(sed -n 2p out/session.txt 2>/dev/null || true)"
SHORT="$(printf '%s' "$BASE_SHA" | cut -c1-7)"
AUTH="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')"
REMOTE="https://github.com/$GITHUB_REPO.git"
PR_URL=none

# --- The size limit, enforced on the diff rather than trusted. ---
# @ref LLP 0002#rules — a proven change over the limit becomes a question
if [ "$STATUS" = done ]; then
  git add -A
  GUARD="$(git diff --cached --numstat | node "$F" scope-guard "$KIND")"
  DELETED_TESTS="$(git diff --cached --diff-filter=D --name-only | grep -E '(__tests__/|\.(test|spec)\.[jt]sx?$|^\.maestro/)' || true)"
  [ -z "$DELETED_TESTS" ] || GUARD="${GUARD:+$GUARD; }it deletes tests: $DELETED_TESTS"
  if [ -n "$GUARD" ]; then
    echo "Size limit: $GUARD" >&2
    git diff --cached > out/rejected.patch || true
    git reset --quiet
    STATUS=question
    {
      echo "The change is proven on the simulator but over the size limit: $GUARD."
      echo
      echo "A change this size is a design decision. The diff is \`rejected.patch\` in the run's \`work\` artifact. Should I open it as a PR anyway, split it, or is there a smaller fix you have in mind? Answer here and add the \`ready\` label."
    } > out/comment.md
  fi
fi

# --- Proof captures, on a branch that is never merged. Additive. ---
# Pushed before the work branch: a PR never opens without its proof.
PROOF_BRANCH="$(node "$F" proof-branch "$ISSUE" "$BASE_SHA" "$WORKFLOW_URL")"
if [ "$STATUS" = done ]; then
  P="$(mktemp -d)"
  cp -R out/proof/. "$P"/
  printf 'Proof captures for #%s, branched from %s.\n\nRecorded on [EAS Simulator](%s) by the factory agent session ([run](%s)). Never merged.\n' \
    "$ISSUE" "$BASE_SHA" "$SESSION_URL" "$WORKFLOW_URL" > "$P/README.md"
  ID=(-c user.name="Baggins factory" -c user.email="factory@users.noreply.github.com")
  if ! { git -C "$P" init --quiet -b "$PROOF_BRANCH" && git -C "$P" add -A \
    && git -C "$P" "${ID[@]}" commit --quiet -m "Proof captures for #$ISSUE at $SHORT" \
    && git -C "$P" -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$PROOF_BRANCH"; }; then
    echo "Proof branch push failed." >&2
    git diff --cached > out/rejected.patch || true
    git reset --quiet
    STATUS=question
    printf 'The change is proven, but the run could not push its proof to `%s`, so it opened no PR. The diff is `rejected.patch` and the captures are `proof/` in the run'"'"'s `work` artifact. Add the `ready` label to try again.\n' "$PROOF_BRANCH" > out/comment.md
  fi
  rm -rf -- "$P"
fi

if [ "$STATUS" = done ]; then
  [ -s out/commit-msg.txt ] || printf 'Resolve #%s\n' "$ISSUE" > out/commit-msg.txt
  git commit --quiet -F out/commit-msg.txt
  # A racing run's push fails as non-fast-forward, which is the point.
  git -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$BRANCH"

  # A private repo's raw URLs 404 through GitHub's image proxy; use blob links.
  PRIVATE="$(node "$F" field out/repo.json private)"
  BASE="$(node "$F" field out/repo.json default_branch)"
  if [ "$PRIVATE" = "true" ]; then
    B="https://github.com/$GITHUB_REPO/blob/$PROOF_BRANCH"
    ROW="| [before]($B/decisive-before.png) | [after]($B/decisive-after.png) |"
  else
    B="https://raw.githubusercontent.com/$GITHUB_REPO/$PROOF_BRANCH"
    ROW="| ![before]($B/decisive-before.png) | ![after]($B/decisive-after.png) |"
  fi
  IMAGES="$(printf '| Before | After |\n|---|---|\n%s' "$ROW")"
  PROOF_LINK="[\`$PROOF_BRANCH\`](https://github.com/$GITHUB_REPO/tree/$PROOF_BRANCH), not merged"

  [ -s out/pr-body.md ] || printf 'Closes #%s\n\n{{PROOF_IMAGES}}\n\nProof captures: {{PROOF_BRANCH}}\n' "$ISSUE" > out/pr-body.md
  IMAGES="$IMAGES" PROOF_LINK="$PROOF_LINK" node -e '
    const fs = require("fs");
    let body = fs.readFileSync("out/pr-body.md", "utf8");
    body = body.replace(/^.*\{\{PROOF_IMAGES\}\}.*$/m, process.env.IMAGES).replace(/\{\{PROOF_BRANCH\}\}/g, process.env.PROOF_LINK);
    const closes = `Closes #${process.env.ISSUE}`;
    if (!body.startsWith(closes)) body = `${closes}\n\n${body}`;
    fs.writeFileSync("out/pr-body.md", body);
  '
  [ -s out/pr-title.txt ] || printf 'Resolve #%s\n' "$ISSUE" > out/pr-title.txt
  PR_URL="$(node "$F" open-pr "$BRANCH" "$BASE" out/pr-title.txt out/pr-body.md)"
  [ -s out/comment.md ] || printf 'Proven on [the simulator](%s) and opened as a PR.\n' "${SESSION_URL:-$WORKFLOW_URL}" > out/comment.md
fi

node "$F" finish "$ISSUE" out "$STATUS" "$PR_URL"
printf '%s\n' "$STATUS" > out/final-status.txt
printf '%s\n' "$PR_URL" > out/pr-url.txt
echo "$GITHUB_REPO#$ISSUE: $STATUS ($KIND) at $SHORT, build $BUILD_ID, $PR_URL, ${SESSION_URL:-no session}"
