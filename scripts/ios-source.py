"""Writes the SideStore / AltStore source for the iPhone test build.

    python3 scripts/ios-source.py Glorp.ipa <version> <build> <download url> > source.json

Run by the publish job in .github/workflows/ios.yml. The source lists one
version, the one just built; SideStore offers it as an update when the
version or build number is newer than what's installed. The version and
build must be the ones in the .ipa (CFBundleShortVersionString and
CFBundleVersion), which the workflow sets from glorp.version and the run
number.
"""

import datetime
import json
import os
import sys

ipa, version, build, url = sys.argv[1:5]
site = "https://strawwaffle.dev/glorp"
about = (
    "A destiny.gg chat app: chat with its emotes and flairs, the streams, and the "
    "community's tools in one menu. Test builds for iPhone and iPad; expect rough edges. "
    "Glorp is an unofficial community app, not affiliated with destiny.gg or Destiny."
)

source = {
    "name": "Glorp",
    "identifier": "io.github.strawwaffle.glorp.source",
    "subtitle": "Test builds of Glorp for iPhone",
    "description": about,
    "website": f"{site}/ios/",
    "iconURL": f"{site}/glorp.png",
    "tintColor": "#6FAE1F",
    "apps": [
        {
            "name": "Glorp",
            "bundleIdentifier": "io.github.strawwaffle.glorp",
            "developerName": "StrawWaffle",
            "subtitle": "destiny.gg chat, unofficial",
            "localizedDescription": about,
            "iconURL": f"{site}/glorp.png",
            "tintColor": "#6FAE1F",
            "category": "social",
            "versions": [
                {
                    "version": version,
                    "buildVersion": build,
                    "date": datetime.date.today().isoformat(),
                    "localizedDescription": f"Test build {version} (build {build}). What's new: {site}/ios/",
                    "downloadURL": url,
                    "size": os.path.getsize(ipa),
                    "minOSVersion": "16.0",
                }
            ],
            "appPermissions": {"entitlements": [], "privacy": {}},
        }
    ],
    "news": [],
}

json.dump(source, sys.stdout, indent=2)
sys.stdout.write("\n")
