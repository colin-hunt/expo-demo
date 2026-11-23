#!/usr/bin/env bash
# The last step of issue-to-pr.yml, run on every path. Reads the agent's
# out/result.json, enforces the size limit on the real diff, and for a proven
# change: commits, pushes the work branch and the proof branch, and opens the
# PR. Then swaps the labels and finishes the run comment.
#
# Pushes only factory/issue-<n> and factory-proof/issue-<n>-<sha>, never with
# --force. The token goes in a header, never in a URL git might print.
set -eo pipefail

F=/tmp/agent/factory.mjs
STATUS="$( [ -f out/result.json ] && node "$F" field out/result.json status || true )"
case "$STATUS" in done|question) ;; *) STATUS=tooling ;; esac
KIND="$( [ -f out/result.json ] && node "$F" field out/result.json kind || true )"
case "$KIND" in Bug|Feature) ;; *) KIND="${KIND_HINT:-Bug}" ;; esac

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

if [ "$STATUS" = done ]; then
  [ -s out/commit-msg.txt ] || printf 'Resolve #%s\n' "$ISSUE" > out/commit-msg.txt
  git commit --quiet -F out/commit-msg.txt
  # A racing run's push fails as non-fast-forward, which is the point.
  git -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$BRANCH"

  # --- Proof captures, on a branch that is never merged. Additive. ---
  PROOF_BRANCH="factory-proof/issue-$ISSUE-$SHORT"
  PROOF_OK=false
  if ls out/proof/* >/dev/null 2>&1; then
    P="$(mktemp -d)"
    cp -R out/proof/. "$P"/
    printf 'Proof captures for #%s, branched from %s.\n\nRecorded on [EAS Simulator](%s) by the work workflow ([run](%s)). Never merged.\n' \
      "$ISSUE" "$BASE_SHA" "$SESSION_URL" "$WORKFLOW_URL" > "$P/README.md"
    ID=(-c user.name="Baggins factory" -c user.email="factory@users.noreply.github.com")
    if git -C "$P" init --quiet -b "$PROOF_BRANCH" && git -C "$P" add -A \
      && git -C "$P" "${ID[@]}" commit --quiet -m "Proof captures for #$ISSUE at $SHORT" \
      && git -C "$P" -c http.extraheader="$AUTH" push --quiet "$REMOTE" "HEAD:refs/heads/$PROOF_BRANCH"; then
      PROOF_OK=true
    else
      echo "Proof branch push failed; opening the PR without images." >&2
    fi
    rm -rf -- "$P"
  fi

  # A private repo's raw URLs 404 through GitHub's image proxy; use blob links.
  PRIVATE="$(node "$F" field out/repo.json private)"
  BASE="$(node "$F" field out/repo.json default_branch)"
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
