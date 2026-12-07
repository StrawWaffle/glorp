#!/usr/bin/env bash
# Publishes the version in gradle.properties: builds the release APK, checks
# it's signed with Glorp's release key, writes its SHA-256, tags the commit,
# and puts the APK and the mapping file for crash reports on strawwaffle.dev
# (https://strawwaffle.dev/dl/glorp/), where the app's update check and the
# releases page read releases.json (docs/RELEASES.md). GitHub gets a copy of
# the release too, when it answers; it's optional.
#
#   scripts/release.sh notes.md
#
# notes.md becomes the release text. A version ending in -test.N (set in
# gradle.properties) is published as a test version. Needs the release key in
# ~/.secrets/glorp/ and the upload key ~/.ssh/id_ed25519_sw_release (this PC
# only); for the GitHub copy, StrawWaffle's GitHub login in Git Credential
# Manager.
#
# Safe to run again after a failure: a built APK whose checksum file matches is
# reused, an existing tag on this commit is kept, the server takes the same
# file twice (never different bytes under one name), and releases.json is
# rebuilt from the live one.
set -euo pipefail
# Python reads and writes UTF-8 everywhere here: on Windows it otherwise uses
# cp1252 and fails on characters like "→" in the notes (0.1.77 stopped on it).
export PYTHONUTF8=1
cd "$(dirname "$0")/.."

notes=${1:?usage: scripts/release.sh notes.md}
[ -s "$notes" ] || { echo "No notes in $notes."; exit 1; }
version=$(sed -n 's/^glorp.version=//p' gradle.properties | tr -d '\r')
tag="v$version"
repo=StrawWaffle/glorp
dl=https://strawwaffle.dev/dl/glorp
vps() {
  ssh -i ~/.ssh/id_ed25519_sw_release -o IdentitiesOnly=yes -o BatchMode=yes ubuntu@141.253.124.137 "$@"
}

[ -z "$(git status --porcelain)" ] || { echo "Commit everything first."; exit 1; }
resuming=
if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
  [ "$(git rev-parse "$tag^{commit}")" = "$(git rev-parse HEAD)" ] \
    || { echo "$tag already exists on another commit."; exit 1; }
  echo "$tag is already on this commit: carrying on with that release."
  resuming=1
fi
# Only StrawWaffle's login in Git Credential Manager, never another helper's (gh).
gh_cred=(-c "credential.https://github.com.helper=" -c "credential.https://github.com.helper=manager")

out=build/release
mkdir -p "$out"
name="glorp-$version.apk"
mapping="mapping-glorp-$version.txt"
export JAVA_HOME=${JAVA_HOME:-"/c/Program Files/Android/Android Studio/jbr"}

# A rebuilt APK can differ by a byte, and the server keeps the first one it got:
# a run carrying on reuses the one already built for this version.
if [ -n "$resuming" ] && [ -s "$out/$name" ] && [ -s "$out/$mapping" ] && (cd "$out" && sha256sum -c --status "$name.sha256" 2>/dev/null); then
  echo "Using $out/$name, built before."
else
  ./gradlew -q :androidApp:assembleRelease --console=plain
  cp androidApp/build/outputs/apk/release/androidApp-release.apk "$out/$name"
  # The map from minified names back to the code, for reading crash reports
  # (scripts/retrace.sh).
  cp androidApp/build/outputs/mapping/release/mapping.txt "$out/$mapping"
fi

# Signed with the release key, or phones would refuse it as an update.
sdk=${ANDROID_HOME:-"$LOCALAPPDATA/Android/Sdk"}
apksigner=$(ls -d "$sdk"/build-tools/*/ | sort -V | tail -1)apksigner.bat
props="$HOME/.secrets/glorp/release.properties"
store=$(sed -n 's/^storeFile=//p' "$props" | tr -d '\r')
alias=$(sed -n 's/^keyAlias=//p' "$props" | tr -d '\r')
# The password goes to keytool through its environment, never the command line.
want=$(GLORP_STOREPASS=$(sed -n 's/^storePassword=//p' "$props" | tr -d '\r\n') \
  "$JAVA_HOME/bin/keytool" -list -v -keystore "$store" -alias "$alias" -storepass:env GLORP_STOREPASS 2>/dev/null \
  | sed -n 's/^\s*SHA256: //p' | tr -d ':' | tr 'A-F' 'a-f')
got=$("$apksigner" verify --print-certs "$out/$name" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | tr -d '\r')
[ -n "$want" ] && [ "$want" = "$got" ] || { echo "The APK isn't signed with the release key."; exit 1; }

(cd "$out" && sha256sum "$name" > "$name.sha256")
sha=$(cut -c1-64 "$out/$name.sha256")
size=$(wc -c < "$out/$name" | tr -d ' ')

# The tag, pushed to every push address of origin (Forgejo, GitHub, GitLab) one
# by one, so one that's down doesn't stop the others.
git rev-parse -q --verify "refs/tags/$tag" >/dev/null || git tag -a "$tag" -m "Glorp $version"
pushed=0
while read -r url; do
  if GCM_INTERACTIVE=never git "${gh_cred[@]}" push -q "$url" main "$tag"; then pushed=$((pushed + 1))
  else echo "Couldn't push to $url; push main and $tag there later."; fi
done < <(git remote get-url --push --all origin)
[ "$pushed" -gt 0 ] || { echo "No remote took the push."; exit 1; }

# The files, then releases.json, then the old files go.
vps put glorp "$name" < "$out/$name"
vps put glorp "$mapping" < "$out/$mapping"

# The live list, past any cache. Missing (404) only before the first release here;
# any other failure stops, or older releases would drop out of the list.
live=$(mktemp)
trap 'rm -f "$live"' EXIT
code=$(curl -s -o "$live" -w '%{http_code}' "$dl/releases.json?fresh=$(date +%s)" || true)
case "$code" in
  200) ;;
  404) echo '{"releases":[]}' > "$live" ;;
  *) echo "Couldn't read $dl/releases.json (HTTP $code)."; exit 1 ;;
esac

python - "$live" "$version" "$tag" "$notes" "$name" "$size" "$sha" "$mapping" > "$out/releases.json" <<'PY'
import datetime, json, re, sys
live, version, tag, notes, apk, size, sha, mapping = sys.argv[1:9]
KEEP = 3

def key(v):
    # As the app's isNewer: a test version comes before its release.
    nums = [int(x) if x.isdigit() else 0 for x in v.split("-")[0].split(".")]
    nums += [0] * (3 - len(nums))
    m = re.search(r"-test\.(\d+)", v)
    return nums + [int(m.group(1)) if m else 10**9]

old = json.load(open(live, encoding="utf-8")).get("releases", [])
same = next((r for r in old if r.get("version") == version), None)
entry = {
    "version": version,
    "tag": tag,
    "date": (same or {}).get("date") or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
    "prerelease": "-test." in version,
    "notes": open(notes, encoding="utf-8").read().strip(),
    "android": {"apk": apk, "size": int(size), "sha256": sha, "mapping": mapping},
}
if same and same.get("ios"):
    entry["ios"] = same["ios"]
releases = sorted([r for r in old if r.get("version") != version] + [entry], key=lambda r: key(r["version"]), reverse=True)
kept = releases[:KEEP]
# Never leave the list without a full release: the newest stays even past the 3.
stable = next((r for r in releases if not r.get("prerelease")), None)
if stable and stable not in kept:
    kept.append(stable)
print(json.dumps({
    "schema": 1,
    "app": "glorp",
    "page": "https://strawwaffle.dev/glorp/releases/",
    "updated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "releases": kept,
}, indent=2, ensure_ascii=False))
PY
vps index glorp < "$out/releases.json"

# What the server serves must be what was built, before anything is pruned.
served=$(curl -sf "$dl/$name" | sha256sum | cut -c1-64)
[ "$served" = "$sha" ] || { echo "$dl/$name doesn't match the APK built here (got $served)."; exit 1; }
vps prune glorp
echo "Published $dl/$name"
echo "  sha256 $sha"
echo "  https://strawwaffle.dev/glorp/releases/"

# A copy on GitHub, for Obtainium and anyone who looks there. Optional: when
# GitHub doesn't answer (the account was hidden on 6 Dec 2026), say so and stop.
token=$(printf "protocol=https\nhost=github.com\nusername=StrawWaffle\n\n" | GCM_INTERACTIVE=never git "${gh_cred[@]}" credential fill 2>/dev/null | sed -n 's/^password=//p' || true)
if [ -z "$token" ]; then echo "No GitHub login for StrawWaffle: no GitHub copy (optional)."; exit 0; fi
auth=(-H "Authorization: Bearer $token" -H "Accept: application/vnd.github+json")
code=$(curl -s -o /dev/null -w '%{http_code}' "${auth[@]}" "https://api.github.com/repos/$repo" || true)
if [ "$code" != 200 ]; then
  echo "GitHub isn't answering for $repo (HTTP $code): no GitHub copy (optional). Run this script again later to add it."
  exit 0
fi

# A test version (0.1.23-test.1) is a pre-release there, as in releases.json.
id=$(curl -sf "${auth[@]}" "https://api.github.com/repos/$repo/releases/tags/$tag" | python -c 'import json,sys; print(json.load(sys.stdin)["id"])' 2>/dev/null | tr -d '\r' || true)
if [ -z "$id" ]; then
  body=$(python -c 'import json,sys; v=sys.argv[2]; print(json.dumps({"tag_name":sys.argv[1],"name":"Glorp "+v+(" (test)" if "-test." in v else ""),"prerelease":"-test." in v,"body":open(sys.argv[3],encoding="utf-8").read()}))' "$tag" "$version" "$notes")
  id=$(curl -sf "${auth[@]}" -X POST "https://api.github.com/repos/$repo/releases" -d "$body" | python -c 'import json,sys; print(json.load(sys.stdin)["id"])' | tr -d '\r')
fi
for file in "$name" "$name.sha256" "$mapping"; do
  type=$([ "${file##*.}" = apk ] && echo application/vnd.android.package-archive || echo text/plain)
  # 422: already uploaded by an earlier run.
  code=$(curl -s -o /dev/null -w '%{http_code}' "${auth[@]}" -H "Content-Type: $type" --data-binary "@$out/$file" \
    "https://uploads.github.com/repos/$repo/releases/$id/assets?name=$file" || true)
  case "$code" in 201|422) ;; *) echo "GitHub didn't take $file (HTTP $code)." ;; esac
done
echo "GitHub copy: https://github.com/$repo/releases/tag/$tag"
