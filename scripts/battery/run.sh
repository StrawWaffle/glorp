#!/usr/bin/env bash
# Battery runs on the Android test devices: Glorp against destiny.gg in Chrome.
# See docs/BATTERY.md for the method and the setup each device needs first.
#
#   scripts/battery/run.sh setup              settings for a run (brightness, volume, timeout)
#   scripts/battery/run.sh session [n]        n sessions (default 1): charge, discharge, pull
#   scripts/battery/run.sh charge on|off      the charger switch, confirmed on the devices
#   scripts/battery/run.sh status             each device's battery and charging state
#   scripts/battery/run.sh streams            does each configured stream play (Glorp, each device)
#   scripts/battery/run.sh stop               end a session early (devices stop, switch on)
#
# Settings come from scripts/battery/battery.conf (copy battery.conf.example).
# The charger switch's webhook address is read from
# ~/.config/charger-switch/webhook-url at the moment it's used, never printed.
set -euo pipefail

# Git Bash would turn the devices' /data/... paths into Windows paths; local
# paths are given as C:/... instead, which both bash and adb.exe read.
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))"
# BATTERY_CONF=... picks another settings file (one that sources battery.conf
# and changes the scenarios, say; size.conf.example).
CONF="${BATTERY_CONF:-$HERE/battery.conf}"
[ -f "$CONF" ] || { echo "No $CONF; copy battery.conf.example and fill it in." >&2; exit 1; }
# shellcheck source=/dev/null
. "$CONF"

export ANDROID_ADB_SERVER_PORT="${ADB_PORT:-5038}"
ADB="${ADB:-$(echo "$LOCALAPPDATA"/Microsoft/WinGet/Packages/Genymobile.scrcpy*/*/adb.exe)}"
WEBHOOK_FILE="${WEBHOOK_FILE:-$HOME/.config/charger-switch/webhook-url}"
DDIR=/data/local/tmp/glorpbat
RESULTS="${RESULTS:-$HERE/results}"

log() { echo "$(date '+%H:%M:%S') $*"; }
a() { local d=$1; shift; "$ADB" -s "$d" "$@"; }
sh_on() { local d=$1; shift; "$ADB" -s "$d" shell "$@" | tr -d '\r'; }

# status: 2 charging, 3 discharging, 4 not charging, 5 full
# Never fails: a device that's gone for a moment reads as nothing (an adb
# server restart once dropped the tablet mid-charge, and the failed read
# ended the whole run under set -e, 22 Dec 2026).
batt() { { sh_on "$1" dumpsys battery | awk -F': ' -v k="$2" '$1 ~ "^ +"k"$" {print $2; exit}'; } 2>/dev/null || true; }

# Wireless devices again, if a restarted adb server forgot them.
reconnect() {
  local d
  for d in "${DEVICES[@]}"; do
    case $d in *:*) [ "$(a "$d" get-state 2>/dev/null)" = device ] || "$ADB" connect "$d" >/dev/null 2>&1 || true ;; esac
  done
}

# Is the device on its charger? Any of AC/USB/wireless powered. The Beam
# reports its charger as AC at first, then as USB; its data port to the PC
# doesn't count as power (checked). Status can't tell: a full Beam on its
# charger says 4 (not charging), not 5.
charging() { sh_on "$1" dumpsys battery | grep -qE '^ +(AC|USB|Wireless) powered: true'; }

connect() {
  for d in "${DEVICES[@]}"; do
    case $d in *:*) "$ADB" connect "$d" >/dev/null || true ;; esac
    [ "$(a "$d" get-state 2>/dev/null)" = device ] || { log "$d is not reachable over adb"; return 1; }
  done
}

post_switch() {
  local url; url="$(tr -d '\r\n' < "$WEBHOOK_FILE")"
  curl -s -X POST "$url" -H "Content-Type: application/json" -d "{\"state\":\"$1\"}" > /dev/null
}

# Switches the charger and waits until every device agrees; one retry, then gives up.
charge() {
  local want=$1 try t ok
  for try in 1 2; do
    post_switch "$want"
    for t in $(seq 1 8); do
      sleep 2; ok=1
      for d in "${DEVICES[@]}"; do
        if [ "$want" = on ]; then charging "$d" || ok=0; else ! charging "$d" || ok=0; fi
      done
      [ $ok = 1 ] && { log "charger $want (confirmed on every device)"; return 0; }
    done
    log "charger $want: not seen on every device after 16 s (try $try)"
  done
  return 1
}

safe_exit() {
  local rc=$?
  if [ "${SESSION_RUNNING:-0}" = 1 ]; then
    # A loop, not $DDIR/*/stop: the device's shell leaves a pattern for a file
    # that doesn't exist yet as it is.
    for d in "${DEVICES[@]}"; do sh_on "$d" "for f in $DDIR/S*/; do touch \$f/stop; done" 2>/dev/null || true; done
    post_switch on || true
    log "stopped; charger switched on"
  fi
  exit $rc
}

status() {
  for d in "${DEVICES[@]}"; do
    echo "$d: level $(batt "$d" level)%, status $(batt "$d" status), temp $(batt "$d" temperature)"
  done
}

# Landscape, rotation locked, so a device can't turn when it's moved (the
# Beam ran session 5 in portrait after its charger was replugged, 22 Dec
# 2026). user_rotation counts from the screen's natural way up: 1 (90°) on a
# portrait-first device like the Beam, 0 on a landscape-first one like the tablet.
lock_landscape() {
  local d
  for d in "${DEVICES[@]}"; do
    sh_on "$d" 'set -- $(wm size | tail -1 | sed "s/.*: //; s/x/ /"); r=0; [ "$1" -lt "$2" ] && r=1;
      settings put system accelerometer_rotation 0; settings put system user_rotation $r'
  done
}

setup() {
  lock_landscape
  for d in "${DEVICES[@]}"; do
    sh_on "$d" "settings put system screen_brightness_mode 0;
      settings put system screen_brightness $BRIGHTNESS;
      settings put system screen_off_timeout 2147483647;
      media volume --stream 3 --set 0 >/dev/null 2>&1 || cmd media_session volume --stream 3 --set 0 >/dev/null 2>&1;
      mkdir -p $DDIR"
    a "$d" push "$HERE/device.sh" $DDIR/device.sh >/dev/null
    sh_on "$d" "chmod 755 $DDIR/device.sh"
    log "$d: landscape (rotation locked), brightness $BRIGHTNESS (manual), screen stays on, media volume 0, runner pushed"
  done
}

# One order per session: the scenarios turned by the session number and
# reversed on odd sessions, so each lands at different battery levels and
# after different neighbours across sessions.
order_for() {
  local n=$1 i k=${#SCENARIOS[@]} out=()
  for i in $(seq 0 $((k - 1))); do out+=("${SCENARIOS[$(( (i + n) % k ))]}"); done
  if [ $((n % 2)) = 1 ]; then
    local rev=(); for ((i = k - 1; i >= 0; i--)); do rev+=("${out[$i]}"); done; out=("${rev[@]}")
  fi
  echo "${out[*]}"
}

# Chrome's DevTools socket on each device, at its own local port (9444, 9445, ...).
cdp_port() { local i=0 d; for d in "${DEVICES[@]}"; do [ "$d" = "$1" ] && { echo $((CDP_BASE_PORT + i)); return; }; i=$((i + 1)); done; }
forward_cdp() { local d; for d in "${DEVICES[@]}"; do a "$d" forward tcp:"$(cdp_port "$d")" localabstract:chrome_devtools_remote >/dev/null; done; }

# Close Chrome's tabs before a session: a new one opens each step, and they'd pile up.
tidy_chrome() {
  local d
  forward_cdp
  for d in "${DEVICES[@]}"; do
    sh_on "$d" "am start -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1"
    sleep 3
    node "$HERE/chrome.mjs" "$(cdp_port "$d")" tidy >/dev/null 2>&1 || log "$d: couldn't close Chrome's tabs"
    sh_on "$d" "am force-stop com.android.chrome; input keyevent KEYCODE_HOME"
  done
}

# A step that needs the player pressed (Chrome on YouTube or Rumble) leaves a
# "click" file; press it through DevTools and delete the file. Logged either way.
serve_clicks() {
  local name=$1 d port out
  reconnect
  for d in "${DEVICES[@]}"; do
    sh_on "$d" "[ -e $DDIR/$name/click ] && echo y" | grep -q y || continue
    port=$(cdp_port "$d")
    a "$d" forward tcp:"$port" localabstract:chrome_devtools_remote >/dev/null
    # What the step asks: "play" (press the player), or "big WxH [press]".
    local ask; ask=$(sh_on "$d" "cat $DDIR/$name/click" | head -1) || true
    case $ask in big*) ;; *) ask=play ;; esac
    # shellcheck disable=SC2086
    if out=$(node "$HERE/chrome.mjs" "$port" $ask 2>&1); then
      sh_on "$d" "rm -f $DDIR/$name/click"
      log "$d: $out"
    else
      sh_on "$d" "rm -f $DDIR/$name/click"
      log "$d: player NOT pressed or sized ($(echo "$out" | grep -m1 'Error' | cut -c1-120)); the step's check will show it"
    fi
  done
}

# The results folder's name for a device: NAMES in battery.conf, in the order
# of DEVICES, else its model. Never the adb serial: the tablet's is its LAN address.
name_of() {
  local i=0 d
  for d in "${DEVICES[@]}"; do
    if [ "$d" = "$1" ]; then
      [ -n "${NAMES[$i]:-}" ] && { echo "${NAMES[$i]}"; return; }
      sh_on "$1" getprop ro.product.model | tr -c 'A-Za-z0-9\n-' '_'; return
    fi
    i=$((i + 1))
  done
}

streams() {
  local d e
  local dec="dumpsys media.resource_manager | sed -n '/Processes:/,/Events logs/p' | grep -c 'non-secure-codec/video-codec'; true"
  for d in "${DEVICES[@]}"; do
    for e in "kick/$KICK" "youtube/$YT" "twitch/$TW" ${RUMBLE:+"rumble/$RUMBLE"}; do
      sh_on "$d" "am force-stop com.android.chrome; am force-stop $GLORP; am start -n $GLORP/io.github.strawwaffle.glorp.MainActivity --es embed $e >/dev/null"
      # YouTube takes up to 90 s to start on the tablet (the plugin's tokens).
      local n=0 t
      for t in 1 2 3 4 5 6 7 8 9 10; do sleep 10; n=$(sh_on "$d" "$dec"); [ "$n" -gt 0 ] && break; done
      [ "$n" -gt 0 ] && log "$d $e: plays (after ~$((t * 10)) s)" || log "$d $e: NOT playing after 100 s"
    done
    sh_on "$d" "am force-stop $GLORP; input keyevent KEYCODE_HOME"
  done
}

# Full: every device at 100 and saying full (5) or not charging (4). A battery
# left on the charger for hours can stay at 100 "charging" for good (both did
# before session 3, 21 Dec 2026, the Beam's counter held at 97 %), so after
# FULL_WAIT_MIN minutes at 100 everywhere that counts as full too.
wait_full() {
  log "charging to full"
  local at100=0
  while :; do
    local all=1 top=1 stalled=0
    reconnect
    for d in "${DEVICES[@]}"; do
      local st lv cc; st=$(batt "$d" status); lv=$(batt "$d" level); cc=$(batt "$d" "Charge counter")
      # The Beam can stop charging at 96-97 % while showing 100 and "not
      # charging" (twice, 21-22 Dec 2026). Full there means its counter at
      # FULL_COUNTER; short of it and not charging, the switch is cycled.
      if [ -n "${FULL_COUNTER:-}" ] && [ "${cc:-0}" -gt 0 ] && [ "$cc" -lt "$FULL_COUNTER" ]; then
        all=0; top=0; [ "$st" != 2 ] && stalled=1; continue
      fi
      [ "$lv" = 100 ] || top=0
      [ "$lv" = 100 ] && { [ "$st" = 5 ] || [ "$st" = 4 ]; } || all=0
    done
    [ $all = 1 ] && break
    if [ $stalled = 1 ]; then
      stall_min=$((${stall_min:-0} + 1))
      if [ $stall_min -ge 3 ]; then
        log "a device stopped charging short of full; switching the charger off and on"
        post_switch off; sleep 15; post_switch on; stall_min=0
      fi
    else
      stall_min=0
    fi
    if [ $top = 1 ]; then
      at100=$((at100 + 1))
      [ $at100 -ge "${FULL_WAIT_MIN:-30}" ] && { log "every device at 100 for ${FULL_WAIT_MIN:-30} min, still charging; taking that as full"; break; }
    else
      at100=0
    fi
    sleep 60
  done
  for d in "${DEVICES[@]}"; do log "$d at start: $(sh_on "$d" dumpsys battery | grep -E '^ +(level|status|Charge counter):' | tr -s ' ' | tr '\n' ' ')"; done
  log "every device full; resting ${REST_AFTER_FULL_MIN} min to cool"
  sleep $((REST_AFTER_FULL_MIN * 60))
}

session() {
  local count=${1:-1} s name d
  mkdir -p "$RESULTS"
  for s in $(seq 1 "$count"); do
    local num; num=$(ls "$RESULTS" | grep -c '^S' || true)
    name="S$(printf %03d $((num + 1)))-$(date +%Y%m%d-%H%M)"
    charge on || return 1
    tidy_chrome
    wait_full
    SESSION_RUNNING=1
    local i=0
    for d in "${DEVICES[@]}"; do
      local src=dumpsys; [ "$d" = "${SYSFS_DEVICE:-}" ] && src=sysfs
      local order; order=$(order_for $((num + i)))
      i=$((i + 1))
      printf 'SESSION=%s\nORDER="%s"\nVISIT=%s\nTICKS=%s\nSRC=%s\nGLORP=%s\nYT=%s\nTW=%s\nKICK=%s\nRUMBLE=%s\nSMALL_CHAT=%s\nBIG=%s\n' \
        "$name" "$order" "$VISIT" "$TICKS" "$src" "$GLORP" "$YT" "$TW" "$KICK" "${RUMBLE:-}" \
        "${SMALL_CHAT[$((i - 1))]:-}" "${CHROME_BIG[$((i - 1))]:-}" > "$HERE/.run.conf"
      a "$d" push "$HERE/device.sh" $DDIR/device.sh >/dev/null
      a "$d" push "$HERE/.run.conf" $DDIR/run.conf >/dev/null
      log "$d: order $order"
    done
    rm -f "$HERE/.run.conf"
    lock_landscape
    charge off || { log "charger didn't switch off; stopping"; post_switch on; return 1; }
    for d in "${DEVICES[@]}"; do
      sh_on "$d" "chmod 755 $DDIR/device.sh; setsid sh $DDIR/device.sh > $DDIR/runner.log 2>&1 < /dev/null &"
    done
    log "$name running: $TICKS percent steps on each device, $VISIT per visit"
    # Every 10 s: any player to press? (One small adb call per device; on the
    # tablet that's Wi-Fi, the same for every scenario.) Every 5 min: done yet?
    local tick=0
    while :; do
      sleep 10
      serve_clicks "$name"
      tick=$((tick + 1)); [ $((tick % 30)) = 0 ] || continue
      local left=0
      for d in "${DEVICES[@]}"; do
        sh_on "$d" "[ -e $DDIR/$name/done ] && echo y || echo n" | grep -q y || left=1
      done
      [ $left = 0 ] && break
      for d in "${DEVICES[@]}"; do
        charging "$d" && log "WARNING: $d is charging mid-run (did the switch come back on?)"
      done
    done
    charge on || log "WARNING: charger may still be off"
    SESSION_RUNNING=0
    for d in "${DEVICES[@]}"; do
      local dir="$RESULTS/$name/$(name_of "$d")"
      mkdir -p "$dir"
      a "$d" pull "$DDIR/$name/." "$dir" >/dev/null
      sh_on "$d" "dumpsys package $GLORP | grep -m1 versionName; dumpsys package com.android.chrome | grep -m1 versionName; getprop ro.product.model" > "$dir/versions.txt"
      sh_on "$d" "rm -rf $DDIR/$name"
      log "$d: results in $dir"
    done
  done
}

case "${1:-}" in
  setup) connect; setup ;;
  status) connect; status ;;
  streams) connect; streams ;;
  charge) connect; charge "${2:?on or off}" ;;
  session) connect; trap safe_exit EXIT INT TERM; session "${2:-1}" ;;
  stop)
    connect
    for d in "${DEVICES[@]}"; do sh_on "$d" "for f in $DDIR/S*/; do touch \$f/stop; done"; done
    post_switch on; log "devices told to stop; charger switched on" ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
