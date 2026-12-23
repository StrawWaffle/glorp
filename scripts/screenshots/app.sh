# Helpers for the homepage's app screenshots, sourced by bash:
#   . scripts/screenshots/app.sh <serial>
# A dev build on the device, made-up chat only (dev-frames, chat-demo, dev-answers.json;
# see shared/.../chat/DevDemo.kt). Pictures go to $SHOTS (default ./out/app), as PNGs
# straight from the screen; frame.py crops and sizes them for pages/img.
#
# adb: scrcpy's, on port 5038 (as the battery tests). Git Bash: MSYS_NO_PATHCONV=1.

export MSYS_NO_PATHCONV=1
export ANDROID_ADB_SERVER_PORT=${ANDROID_ADB_SERVER_PORT:-5038}
ADB=${ADB:-/c/Users/Nicol/AppData/Local/Microsoft/WinGet/Packages/Genymobile.scrcpy_Microsoft.Winget.Source_8wekyb3d8bbwe/scrcpy-win64-v5.0.1/adb.exe}
DEV=${1:?serial}
PKG=io.github.strawwaffle.glorp.dev
FILES=/sdcard/Android/data/$PKG/files
SHOTS=${SHOTS:-$PWD/out/app}
mkdir -p "$SHOTS"

d() { "$ADB" -s "$DEV" "$@"; }
sh_() { d shell "$@"; }
winpath() { cygpath -w "$1"; }

# Upright (0) or sideways (1 on a device whose natural way up is portrait).
rotate() { sh_ settings put system accelerometer_rotation 0; sh_ settings put system user_rotation "$1"; sleep 1.5; }
wake() { sh_ input keyevent KEYCODE_WAKEUP; sh_ wm dismiss-keyguard 2>/dev/null; }

# push <local file> <name in files/>
push() { d push "$(winpath "$1")" "$FILES/$2" >/dev/null; }
# frames <file>: chat plays these once it connects (the app deletes the file).
frames() { push "$1" dev-frames; }

# start [extra args for am start]: a fresh start with made-up chat only.
start() {
  sh_ am force-stop $PKG
  sh_ am start -n $PKG/io.github.strawwaffle.glorp.MainActivity --es chat-demo 1 --es demo-any-pictures 1 --es emote-cdn https://r2cdn.destiny.gg --es emote-clock ${EMOTE_CLOCK:-1781474400000} "$@" >/dev/null
}

# The screen's elements, for finding things by their text.
dump() { sh_ uiautomator dump /sdcard/w.xml >/dev/null 2>&1; d exec-out cat /sdcard/w.xml; }
# bounds <exact text or content-desc>: "x1 y1 x2 y2" of the first match.
bounds() {
  dump | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]\+' | tr '\n' ' '
}
# tap_text <text> [tries]: taps it, scrolling down a little while it isn't on screen.
tap_text() {
  local n=${2:-8} b
  for _ in $(seq "$n"); do
    b=$(bounds "$1")
    if [ -n "$b" ]; then set -- $b; sh_ input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); sleep 0.8; return 0; fi
    local s; s=$(sh_ wm size | grep -o '[0-9]*x[0-9]*' | tail -1); local w=${s%x*} h=${s#*x}
    sh_ input swipe $((w/2)) $((h*7/10)) $((w/2)) $((h*4/10)) 300; sleep 0.6
  done
  echo "not found: $1" >&2; return 1
}
back() { sh_ input keyevent BACK; sleep 0.7; }
tap() { sh_ input tap "$1" "$2"; sleep 0.7; }
type_text() { sh_ input text "$(printf %s "$1" | sed 's/ /%s/g')"; }

# shot <name>: the whole screen as $SHOTS/<name>.png
shot() { d exec-out screencap -p > "$SHOTS/$1.png"; echo "$SHOTS/$1.png"; }

# prefs '<json object>': settings the app sets before it reads them, at the next start
# ({"key": "value"} or null to clear; dev builds read files/dev-prefs.json once).
prefs() { local t; t=$(mktemp); printf %s "$1" > "$t"; push "$(cygpath -m "$t")" dev-prefs.json; rm -f "$t"; }
# tap_has <part of a text>: taps the first element whose text contains it.
tap_has() {
  local b; b=$(dump | tr '>' '\n' | grep -E "(text|content-desc)=\"[^\"]*$1" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]\+' | tr '\n' ' ')
  [ -n "$b" ] || { echo "not found: $1" >&2; return 1; }
  set -- $b; sh_ input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); sleep 0.8
}
