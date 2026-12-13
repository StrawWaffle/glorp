# Notices

Short announcements to people running Glorp, from `pages/notices.json`,
published at https://strawwaffle.dev/glorp/notices.json when `main` is pushed
(the Forgejo site workflow deploys `pages/`, so it's live in about a minute).

The apps (Android, iPhone) read it at start and every 6 hours while running;
the userscript on each chat page and every 6 hours while it's open. Plain GET,
nothing sent. The app shows each unread notice as a card at the top of the menu,
with a dot on the menu button; the userscript as a line in chat (once per page),
at the top of About in its settings, and a dot on the Glorp button. Dismissed
ids are kept on the device (app prefs, GM key `glorp-notices-dismissed`), never
synced.

## Format

```json
{
  "schema": 1,
  "notices": [
    {
      "id": "ios-source-moved",
      "title": "Glorp's iPhone source has moved",
      "text": "Add strawwaffle.dev/dl/glorp-ios/source.json in SideStore.",
      "link": "https://strawwaffle.dev/glorp/ios/",
      "linkLabel": "How",
      "platforms": ["ios"],
      "minVersion": "0.1.74",
      "maxVersion": "0.1.80",
      "start": "2026-12-12",
      "end": "2027-01-31"
    }
  ]
}
```

- `id`, `title`, `text`, `platforms` are required. `platforms`: any of
  `android`, `ios`, `userscript`.
- `link` must start with `https://`; `linkLabel` defaults to "Open".
- `minVersion` / `maxVersion` are inclusive: the app's version for `android`
  and `ios`, the userscript's `@version` for `userscript`. Leave one out for no
  limit. A version-limited notice isn't shown where the version is unknown.
- `sources` (optional): only builds marked with one of these sources see the
  notice. An iPhone build is marked by its `GlorpSource` Info.plist key, set at
  build time (`scripts/ios-build.sh --source github`, the `GLORP_SOURCE`
  setting); ordinary builds, Android and the userscript are unmarked, so they
  never show a notice with `sources`. Leave out for every build. Used once so
  far: `github`, the last build in the old GitHub SideStore source
  (`ios-latest` release, 12 Dec 2026), told to move to strawwaffle.dev.
- `start` / `end` are UTC: `2026-12-12` (the whole day) or
  `2026-12-12T18:00:00Z`. Leave out for no limit.
- A notice that can't be read is skipped; a file that isn't `schema` 1 is
  ignored and the last good copy stays.

## Posting and taking down

- Post: add a notice with a new `id` and push. Never reuse an id: anyone who
  dismissed the old one won't see the new one.
- Change the wording: edit it in place (same id) only for small fixes; people
  who dismissed it won't see the change.
- Take down: set `end`, or delete the entry. Ids gone from the file are
  forgotten on devices at the next read.
- Write it as the rest of Glorp's text: plain, short sentences.

Builds older than the notices (app before this feature, userscript before it)
never read the file.
