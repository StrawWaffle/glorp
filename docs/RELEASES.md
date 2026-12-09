# Releases and downloads

Glorp's releases live on strawwaffle.dev, not GitHub (since 6 Dec 2026; the
StrawWaffle GitHub account was hidden that day, and the owner decided Glorp
shouldn't depend on GitHub even once it's back):

- https://strawwaffle.dev/dl/glorp/releases.json: the list of releases, which
  the app's update check (`update/Updates.kt`) and the releases page
  (https://strawwaffle.dev/glorp/releases/, `pages/releases/`) read.
- https://strawwaffle.dev/dl/glorp/<file>: the APKs and mapping files beside it.

The files sit on oracle-vps behind Cloudflare, so downloads and update checks
don't depend on the home server. `releases.json` is cached 60 seconds, every
other file a year: **a file name is never reused for different bytes** (the
server refuses it). Only the newest 3 releases are kept, plus the newest full
release when 3 test versions are newer than it; older files are deleted.

GitHub and GitLab can carry copies (release.sh adds a GitHub release when
GitHub answers), but nothing reads them.

## releases.json

```json
{
  "schema": 1,
  "app": "glorp",
  "page": "https://strawwaffle.dev/glorp/releases/",
  "updated": "2026-12-07T00:12:00Z",
  "releases": [
    {
      "version": "0.1.75",
      "tag": "v0.1.75",
      "date": "2026-12-07",
      "prerelease": false,
      "notes": "Markdown, as in the release notes file.",
      "android": {
        "apk": "glorp-0.1.75.apk",
        "size": 31457280,
        "sha256": "64 lowercase hex characters",
        "mapping": "mapping-glorp-0.1.75.txt"
      }
    }
  ]
}
```

- `releases`: newest first (by version, as `isNewer` orders them: a test
  version comes before its release). At most 3, or 4 with the newest full
  release kept.
- `version`: `glorp.version` from `gradle.properties`; `tag` is `v` + version,
  the git tag.
- `date`: the UTC day it was first published (kept when release.sh runs again).
- `prerelease`: true for a test version (`0.1.23-test.1`). The app offers
  those only with Settings → Updates → "Get test versions" on; the releases
  page marks them.
- `notes`: the release notes as written (Markdown: paragraphs, `-` lists,
  `**bold**`, links). The releases page shows them; the app doesn't yet.
- `android.apk`: a file name in the same folder as releases.json, or an
  `https://` address. `size` in bytes, `sha256` of the whole file. The app
  offers no release without a valid `sha256`, and checks the download against
  it before Android's installer gets it.
- `android.mapping`: the R8 mapping file, for `scripts/retrace.sh`.

Readers ignore what they don't know, so fields can be added without breaking
installed apps. Changing what an existing field means needs `schema: 2`.

## iPhone builds

iPhone test builds have their own folder, https://strawwaffle.dev/dl/glorp-ios/,
separate from Android's releases: they're built on Codemagic
(`codemagic.yaml`, docs/IOS.md) and published by `scripts/ios-publish.sh`,
not by release.sh, so they come and go on their own.

- `Glorp-<version>-b<build>.ipa`: the unsigned .ipa, a new name for every build.
- `source.json`: the SideStore/AltStore source (`scripts/ios-source.py`, the
  newest build only), always at this address and, like releases.json,
  cached only 60 seconds. The server won't replace a file with different
  bytes, so the publish script takes the old one out first (a releases.json
  without `source`, then `prune`) and puts the new one in.
- `releases.json`, the newest 2 builds:

```json
{
  "schema": 1,
  "app": "glorp-ios",
  "page": "https://strawwaffle.dev/glorp/ios/",
  "source": "source.json",
  "updated": "2026-12-09T12:00:00Z",
  "releases": [
    {
      "version": "0.1.78",
      "build": 101,
      "date": "2026-12-09",
      "commit": "git commit it was built from",
      "ios": { "ipa": "Glorp-0.1.78-b101.ipa", "size": 0, "sha256": "…" }
    }
  ]
}
```

The iPhone page (`pages/ios/`) shows the newest .ipa from it. The upload key
(Codemagic's group `glorp_ios_upload`) is locked to the `glorp-ios` folder.

**Every file in the folder must be named somewhere in releases.json** (any
string ending in its name counts), or the next `prune` deletes it.

## The server side

A forced SSH command on oracle-vps (`/usr/local/bin/strawwaffle-dl`, only for
the key `~/.ssh/id_ed25519_sw_release` on the owner's PC), stdin carrying the
data:

    ssh -i ~/.ssh/id_ed25519_sw_release -o IdentitiesOnly=yes -o BatchMode=yes ubuntu@141.253.124.137 <command>

- `put glorp <file>`: stores a file (`glorp-ios` for the iPhone folder, the same commands). Refuses a name that's there with
  different bytes; the same bytes again are fine, so retries are safe.
- `index glorp`: replaces releases.json atomically (must be a JSON object
  with a `releases` list).
- `prune glorp`: deletes every file releases.json doesn't name.
- `list glorp`.

## Publishing

`scripts/release.sh notes.md` (AGENTS.md, "Releasing"): builds and checks
the APK, tags and pushes the tag to each of origin's push addresses (Forgejo,
GitHub, GitLab; one failing doesn't stop the others), `put`s the APK and
mapping, rebuilds releases.json from the live one, uploads it with `index`,
checks the served APK's SHA-256, then `prune`s. Last, a GitHub release, only
when GitHub's API answers for the repo; otherwise it says so and stops there,
and a later run adds it. Running it again after any failure carries on.

## Counting

The app's daily count of versions (the public stats) is a separate request to
the Glorp API, `GET /latest?app=android&version=…&count=1`, at most once per
UTC day and only after the note on counting was answered. Its answer isn't
read. Versions before 0.1.75 read GitHub's release JSON through that endpoint,
so they don't see releases published here: they need 0.1.75 installed by hand
once.
