#!/usr/bin/env bash
# Starts .eas/workflows/release-brand.yml once per brand. BRAND picks the EAS
# project in app.config.ts, so each run goes to that brand's own project.
#
#   scripts/release-brands.sh                # every brand in brands.json
#   scripts/release-brands.sh epignosis      # one brand
#   NOTE="Spring sale" REF=main scripts/release-brands.sh baggins
#
# Without REF, eas-cli uploads this checkout as it is. stdin is closed because
# workflow:run reads inputs as JSON from a stdin that is not a terminal.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -eq 0 ]; then
  ALL="$(node -p 'Object.keys(require("./brands.json")).join(" ")')"
  set -- $ALL
fi
NOTE="${NOTE:-Update $(date -u '+%Y-%m-%d %H:%M') UTC}"

for brand in "$@"; do
  echo "== $brand"
  BRAND="$brand" npx --yes eas-cli@latest workflow:run .eas/workflows/release-brand.yml \
    -F brand="$brand" -F note="$NOTE" ${REF:+--ref "$REF"} --non-interactive < /dev/null
done
