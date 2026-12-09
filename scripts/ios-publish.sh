#!/usr/bin/env bash
# Publishes an iPhone test build to https://strawwaffle.dev/dl/glorp-ios/.
# Run by codemagic.yaml's last step:
#
#   scripts/ios-publish.sh Glorp-<version>-b<build>.ipa <version> <build> <commit>
#
# - the .ipa, under its own name (a name never gets different bytes);
# - source.json, the SideStore/AltStore source (scripts/ios-source.py), always
#   at the same address and cached only 60 seconds, like releases.json;
# - releases.json: the newest 2 builds, and `source` naming source.json, so
#   `prune` keeps it.
#
# The upload key comes from Codemagic's group glorp_ios_upload, base64 in
# GLORP_IOS_DEPLOY_KEY_B64, and the server's host key in GLORP_IOS_KNOWN_HOSTS.
# The key is locked to the strawwaffle-dl forced command for glorp-ios only
# (docs/RELEASES.md, "The server side").
set -euo pipefail

ipa=$1 version=$2 build=$3 commit=${4:-}
base=https://strawwaffle.dev/dl/glorp-ios
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

umask 077
printf '%s' "$GLORP_IOS_DEPLOY_KEY_B64" | base64 --decode > "$work/key"
printf '%s\n' "$GLORP_IOS_KNOWN_HOSTS" > "$work/known_hosts"
vps() {
  ssh -i "$work/key" -o IdentitiesOnly=yes -o BatchMode=yes \
    -o UserKnownHostsFile="$work/known_hosts" -o StrictHostKeyChecking=yes \
    ubuntu@141.253.124.137 "$@"
}
umask 022

sha=$(shasum -a 256 "$ipa" | cut -c1-64)
size=$(stat -f %z "$ipa")
echo "$ipa: $size bytes, sha256 $sha"
vps put glorp-ios "$ipa" < "$ipa"

python3 scripts/ios-source.py "$ipa" "$version" "$build" "$base/$ipa" > "$work/source.json"

# The live list (a query string gets past the 60-second cache), the new build
# on top, the newest 2 kept.
curl -fsS "$base/releases.json?b=$build" -o "$work/live.json" 2>/dev/null || echo '{"releases": []}' > "$work/live.json"
python3 - "$work/live.json" "$ipa" "$version" "$build" "$size" "$sha" "$commit" > "$work/releases.json" <<'EOF'
import datetime, json, sys
live, ipa, version, build, size, sha, commit = sys.argv[1:8]
now = datetime.datetime.now(datetime.timezone.utc)
new = {
    "version": version,
    "build": int(build),
    "date": now.date().isoformat(),
    "commit": commit,
    "ios": {"ipa": ipa, "size": int(size), "sha256": sha},
}
old = [r for r in json.load(open(live)).get("releases", []) if r.get("ios", {}).get("ipa") != ipa]
releases = sorted([new] + old, key=lambda r: r.get("build", 0), reverse=True)[:2]
json.dump({
    "schema": 1,
    "app": "glorp-ios",
    "page": "https://strawwaffle.dev/glorp/ios/",
    "source": "source.json",
    "updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
    "releases": releases,
}, sys.stdout, indent=2)
sys.stdout.write("\n")
EOF

# The server never replaces a file with different bytes. source.json keeps its
# name, so an older one is dropped first: a list without `source`, a prune
# (which deletes it), then the new one. SideStore may miss it for a second.
if ! vps put glorp-ios source.json < "$work/source.json"; then
  echo "replacing source.json"
  python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); d.pop("source"); json.dump(d, sys.stdout, indent=2)' "$work/releases.json" | vps index glorp-ios
  vps prune glorp-ios
  vps put glorp-ios source.json < "$work/source.json"
fi
vps index glorp-ios < "$work/releases.json"

# What the server serves must be what was built, before anything is pruned.
served=$(curl -fsSL "$base/$ipa" | shasum -a 256 | cut -c1-64)
[ "$served" = "$sha" ] || { echo "served $ipa has sha256 $served, built $sha" >&2; exit 1; }
vps prune glorp-ios
vps list glorp-ios

echo
echo "Published $version build $build"
echo "  ipa:    $base/$ipa"
echo "  sha256: $sha"
echo "  source: $base/source.json"
