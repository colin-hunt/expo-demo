#!/usr/bin/env bash
# The last step of issue-fix.yml, run on every path. Reads the agent's
# out/result.json, enforces the scope guard on the actual diff, and for a
# proven fix: commits, pushes the fix branch and the proof branch, and opens
# the PR. Then posts the one issue comment and swaps `fix-running` for the
# outcome label.
#
# Pushes only agent-fix/issue-<n> and agent-proof/issue-<n>-<sha>, never with
# --force. The token goes in a header, never in a URL that git might print.
set -eo pipefail

A=/tmp/agent/issue-agent.mjs
STATUS="$( [ -f out/result.json ] && node "$A" field out/result.json status || true )"
case "$STATUS" in
  fixed|not-reproduced-here|fix-unproven|diagnosis-failed|out-of-scope|not-an-expo-project|no-simulator-access) ;;
  *) STATUS=tooling ;;
esac

SESSION_URL="$(sed -n 2p out/session.txt 2>/dev/null || true)"
SHORT="$(printf '%s' "$REPRO_SHA" | cut -c1-7)"
AUTH="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')"
REMOTE="https://github.com/$GITHUB_REPO.git"
PR_URL=''

# --- The scope guard, enforced on the diff rather than trusted. ---
if [ "$STATUS" = "fixed" ]; then
  git add -A
  GUARD="$(git diff --cached --numstat | node "$A" scope-guard)"
  DELETED_TESTS="$(git diff --cached --diff-filter=D --name-only | grep -E '(__tests__/|\.(test|spec)\.[jt]sx?$)' || true)"
  [ -z "$DELETED_TESTS" ] || GUARD="${GUARD:+$GUARD; }it deletes tests: $DELETED_TESTS"
  if [ -n "$GUARD" ]; then
    echo "Scope guard: $GUARD" >&2
    git diff --cached > out/rejected.patch || true
    git reset --quiet
    STATUS=out-of-scope
    {
      echo "**Automated fix — \`out-of-scope\`** · [workflow run]($WORKFLOW_URL)"
      echo
      echo "The agent proved a change on the simulator, but the change failed the scope guard: $GUARD. A change that size or in those files is a design decision, so no PR was opened. The rejected diff is \`rejected.patch\` in the run's \`fix\` artifact."
    } > out/comment.md
  fi
fi

if [ "$STATUS" = "fixed" ]; then
  [ -s out/commit-msg.txt ] || printf 'Fix #%s\n\nRefs #%s\n' "$ISSUE" "$ISSUE" > out/commit-msg.txt
  git commit --quiet -F out/commit-msg.txt
  # A racing run's push fails here as non-fast-forward, which is the point.
  git -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$BRANCH"

  # --- Proof captures, on a branch of their own that is never merged. ---
  # Additive: a failure drops the images, never the PR.
  PROOF_BRANCH="agent-proof/issue-$ISSUE-$SHORT"
  PROOF_OK=false
  if ls out/proof/* >/dev/null 2>&1; then
    P="$(mktemp -d)"
    cp -R out/proof/. "$P"/
    printf 'Proof captures for #%s, fix branched from %s.\n\nRecorded on [EAS Simulator](%s) by the issue-fix workflow ([run](%s)). Never merged.\n' \
      "$ISSUE" "$REPRO_SHA" "$SESSION_URL" "$WORKFLOW_URL" > "$P/README.md"
    ID=(-c user.name="Baggins issue agent" -c user.email="issue-agent@users.noreply.github.com")
    if git -C "$P" init --quiet -b "$PROOF_BRANCH" \
      && git -C "$P" add -A \
      && git -C "$P" "${ID[@]}" commit --quiet -m "Proof captures for #$ISSUE at $SHORT" \
      && git -C "$P" -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$PROOF_BRANCH"; then
      PROOF_OK=true
    else
      echo "Proof branch push failed; opening the PR without images." >&2
    fi
    rm -rf -- "$P"
  fi

  # A private repo's raw URLs 404 through GitHub's image proxy, which fetches
  # without the reviewer's credentials. Those get blob links instead.
  PRIVATE="$(node "$A" field out/repo.json private)"
  BASE="$(node "$A" field out/repo.json default_branch)"
  IMAGES=''
  PROOF_LINK='not published'
  if [ "$PROOF_OK" = true ] && [ -f out/proof/decisive-before.png ] && [ -f out/proof/decisive-after.png ]; then
    if [ "$PRIVATE" = "true" ]; then
      B="https://github.com/$GITHUB_REPO/blob/$PROOF_BRANCH"
      ROW="| [before]($B/decisive-before.png) | [after]($B/decisive-after.png) |"
    else
      B="https://raw.githubusercontent.com/$GITHUB_REPO/$PROOF_BRANCH"
      ROW="| ![before]($B/decisive-before.png) | ![after]($B/decisive-after.png) |"
    fi
    IMAGES="$(printf '| Before | After |\n|---|---|\n%s' "$ROW")"
  fi
  [ "$PROOF_OK" != true ] || PROOF_LINK="[\`$PROOF_BRANCH\`](https://github.com/$GITHUB_REPO/tree/$PROOF_BRANCH), not merged"

  [ -s out/pr-body.md ] || printf 'Fixes #%s\n\n{{PROOF_IMAGES}}\n\nProof captures: {{PROOF_BRANCH}}\n' "$ISSUE" > out/pr-body.md
  IMAGES="$IMAGES" PROOF_LINK="$PROOF_LINK" node -e '
    const fs = require("fs");
    let body = fs.readFileSync("out/pr-body.md", "utf8");
    body = body
      .replace(/^.*\{\{PROOF_IMAGES\}\}.*$/m, process.env.IMAGES)
      .replace(/\{\{PROOF_BRANCH\}\}/g, process.env.PROOF_LINK);
    const fixes = `Fixes #${process.env.ISSUE}`;
    if (!body.startsWith(fixes)) body = `${fixes}\n\n${body}`;
    fs.writeFileSync("out/pr-body.md", body);
  '
  [ -s out/pr-title.txt ] || printf 'Fix: issue #%s\n' "$ISSUE" > out/pr-title.txt
  PR_URL="$(node "$A" open-pr "$BRANCH" "$BASE" out/pr-title.txt out/pr-body.md)"

  # The marker goes on `fixed` only. It is what makes a re-run against the same
  # reproduction a no-op; a bail-out should stay retryable.
  {
    echo "<!-- agent-fix:$ISSUE:$REPRO_SHA -->"
    echo "**Automated fix — \`fixed\`** · [PR]($PR_URL) · \`$SHORT\` · [simulator session](${SESSION_URL:-$WORKFLOW_URL})"
    echo
    echo "Replayed the triage steps before and after the change on one session: the failure signature appears before and is absent after."
  } > out/comment.md
fi

# A tooling failure posts no comment — a broken build is not information about
# the bug — but is still labelled.
COMMENT=''
if [ "$STATUS" != "tooling" ] && [ -s out/comment.md ]; then COMMENT=out/comment.md; fi
node "$A" finish fix "$ISSUE" "$STATUS" "$COMMENT" >/dev/null

# The step turns these into job outputs; set-output is only certain to exist
# in the step's own shell.
printf '%s\n' "$STATUS" > out/final-status.txt
printf '%s\n' "${PR_URL:-none}" > out/pr-url.txt
echo "$GITHUB_REPO#$ISSUE: $STATUS at $SHORT, build $BUILD_ID (reused: $(cat out/build-reused.txt 2>/dev/null)), ${PR_URL:-no PR}, ${SESSION_URL:-no session}"
