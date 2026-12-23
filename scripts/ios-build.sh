#!/usr/bin/env bash
# Starts the iPhone build on Codemagic (codemagic.yaml, workflow `ios`) and
# prints its address. Builds start only this way or by hand in Codemagic:
# the free plan has 500 Mac minutes a month, so don't loop reruns.
#
#   scripts/ios-build.sh [--no-publish] [--shots] [--source NAME] [branch]     (branch: main)
#
# --shots (SHOTS=yes) also takes screenshots with made-up chat on the
# simulator (scripts/screenshots/frames.py), into the build's out/shots.
#
# --source marks the build (Info.plist GlorpSource, GLORP_SOURCE) for notices
# limited to that source (docs/NOTICES.md), e.g. --source github.
#
# The Codemagic API token is read from $CODEMAGIC_TOKEN_FILE
# (default ~/.secrets/glorp/codemagic_api_token).
set -euo pipefail

app=6b193ac212baf1cf16bbfa1d
publish=yes
source=
shots=
while [ $# -gt 0 ]; do
  case $1 in
    --no-publish) publish=no; shift ;;
    --source) source=$2; shift 2 ;;
    --shots) shots=yes; shift ;;
    *) break ;;
  esac
done
branch=${1:-main}
token_file=${CODEMAGIC_TOKEN_FILE:-$HOME/.secrets/glorp/codemagic_api_token}

# Codemagic refuses an empty variable, so GLORP_SOURCE goes only when given.
extra=; [ -n "$source" ] && extra=$(printf ',"GLORP_SOURCE":"%s"' "$source")
[ -n "$shots" ] && extra="$extra,\"SHOTS\":\"yes\""
body=$(printf '{"workflow_id":"ios","branch":"%s","environment":{"variables":{"PUBLISH":"%s"%s}}}' "$branch" "$publish" "$extra")
answer=$(curl -fsS -X POST https://codemagic.io/api/v3/apps/$app/builds \
  -H "x-auth-token: $(cat "$token_file")" -H "Content-Type: application/json" -d "$body")
for py in python3 python; do "$py" -c '' 2>/dev/null && break; done
id=$(printf '%s' "$answer" | "$py" -c 'import json,sys; d=json.load(sys.stdin); print(d.get("data", d)["id"])')
echo "https://codemagic.io/app/$app/build/$id"
