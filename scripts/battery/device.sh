#!/system/bin/sh
# Runs one battery session on the device itself, so the host's adb traffic
# (Wi-Fi on the tablet) stays small and the same for every scenario.
#
# Pushed and started by run.sh. Reads $DIR/run.conf, which sets:
#   SESSION  name of this session (also the output folder)
#   ORDER    scenario names, in order (starts again when it runs out)
#   VISIT    percent steps per visit to a scenario (2: the first takes the
#            app's start-up and the battery reading catching up, the second
#            is the one that counts)
#   TICKS    how many percent steps to measure before stopping
#   SRC      sysfs (reads /sys/class/power_supply/battery, has current) or dumpsys
#   GLORP    Glorp's package; YT, TW, KICK, RUMBLE stream ids
#   SMALL_CHAT  chat's width (dp) for glorp-small-*, so its player is a
#            browser tab's size; BIG  WxH (CSS px) for chrome-big-*, Chrome's
#            player at Glorp's size
#
# Writes $DIR/$SESSION/: samples.csv (every second or two), ticks.csv (each
# percent drop, the scenario that runs from there and which part of its visit
# it is), checks.csv (video decoders 40 s into each step, and whether a click
# asked of the host was done), stepN.png (the screen at that moment, to look
# over afterwards), done (when finished).
#
# A step starts exactly at a percent drop and ends at the next, so each step's
# length is the time one percent took under that scenario.
#
# Chrome doesn't start bigscreen's YouTube or Rumble player by itself (their
# addresses don't ask for autoplay), so for those the runner leaves a "click"
# file and run.sh presses the player through Chrome's DevTools socket, then
# deletes the file.

DIR=/data/local/tmp/glorpbat
. $DIR/run.conf
OUT=$DIR/$SESSION
mkdir -p $OUT
rm -f $OUT/done $OUT/stop
CHROME=com.android.chrome

now() { date +%s; }

if [ "$SRC" = sysfs ]; then
  P=/sys/class/power_supply/battery
  echo "t,level,current_ma,voltage_uv,temp_dc,status" > $OUT/samples.csv
  sample() {
    LEVEL=$(cat $P/capacity)
    echo "$(now),$LEVEL,$(cat $P/current_now),$(cat $P/voltage_now),$(cat $P/temp),$(cat $P/status)" >> $OUT/samples.csv
  }
  WAIT=1
else
  echo "t,level_or_counter,voltage_mv,temp_dc,status,counter" > $OUT/samples.csv
  sample() {
    B=$(dumpsys battery)
    LEVEL=$(echo "$B" | grep '^  level:' | tr -dc 0-9)
    V=$(echo "$B" | grep '^  voltage:' | tr -dc 0-9)
    T=$(echo "$B" | grep '^  temperature:' | tr -dc 0-9)
    S=$(echo "$B" | grep '^  status:' | tr -dc 0-9)
    C=$(echo "$B" | grep '^  Charge counter:' | tr -dc 0-9)
    echo "$(now),$LEVEL,$V,$T,$S,$C" >> $OUT/samples.csv
    # The Beam shows 100 % for the first ~2-3 % after unplugging, while its
    # charge counter (mAh, in steps of 1 % of its 4300 mAh) already falls.
    # Steps then go by the counter: the same 1 % resolution, without the hold.
    [ "${C:-0}" -gt 0 ] && LEVEL=$C
  }
  WAIT=2
fi

stop_apps() {
  am force-stop $CHROME
  am force-stop $GLORP
  input keyevent KEYCODE_HOME
}

chrome() {
  # The application_id makes Chrome reuse one tab instead of opening a new one each step.
  am start -a android.intent.action.VIEW -d "$1" -n $CHROME/com.google.android.apps.chrome.Main \
    -e com.android.browser.application_id glorpbat >/dev/null 2>&1
}

# Glorp with chat beside the video (its default) at chat's default width, or
# $2 dp wide (glorp-small-*). Dev builds take these; they're kept like a drag.
glorp() {
  W=${2:-default}
  if [ -n "$1" ]; then
    am start -n $GLORP/io.github.strawwaffle.glorp.MainActivity --es embed "$1" --es chat-over 0 --es chat-width "$W" >/dev/null 2>&1
  else
    am start -n $GLORP/io.github.strawwaffle.glorp.MainActivity --es chat-over 0 --es chat-width "$W" >/dev/null 2>&1
  fi
}

embed_of() {
  case $1 in
    *-yt) echo "youtube/$YT" ;;
    *-twitch) echo "twitch/$TW" ;;
    *-kick) echo "kick/$KICK" ;;
    *-rumble) echo "rumble/$RUMBLE" ;;
    *) echo "" ;;
  esac
}

# Landscape, locked: user_rotation 1 on a portrait-first screen, 0 otherwise.
# Set at every visit, after the home screen is up: on the Beam, bringing up
# the home screen (the Home key, or an app closing) sets the lock to portrait
# within half a second (checked 22 Dec 2026; session 7 went portrait so).
landscape() {
  set -- $(wm size | tail -1 | sed "s/.*: //; s/x/ /")
  R=0; [ "$1" -lt "$2" ] && R=1
  sleep 2
  for i in 1 2 3; do
    settings put system accelerometer_rotation 0
    settings put system user_rotation $R
    sleep 1
    [ "$(settings get system user_rotation)" = "$R" ] && return
  done
}

start_scenario() {
  stop_apps
  landscape
  rm -f $OUT/click
  E=$(embed_of $1)
  case $1 in
    base) ;;
    glorp-small-*) glorp "$E" "${SMALL_CHAT:-9999}" ;;
    glorp-*) glorp "$E" ;;
    chrome-chat) chrome "https://www.destiny.gg/embed/chat" ;;
    chrome-*) chrome "https://www.destiny.gg/bigscreen#$E" ;;
  esac
  # Asks of the host: press the player (YouTube and Rumble don't start by
  # themselves), and for chrome-big-* make it $BIG first.
  case $1 in
    chrome-big-yt|chrome-big-rumble) echo "big $BIG press" > $OUT/click ;;
    chrome-big-*) echo "big $BIG" > $OUT/click ;;
    chrome-yt|chrome-rumble) echo "play" > $OUT/click ;;
  esac
}

# Video decoders in use (Chrome plays bigscreen's embeds muted, so audio
# players don't show it; a decoder does, for both apps).
# Only those of a live process: the list keeps a decoder of a player that was
# force-stopped mid-stream (the Beam, 22 Dec 2026: a dead Chrome's decoder on
# the home screen, steps that would have read as playing).
decoders() {
  dumpsys media.resource_manager | sed -n '/Processes:/,/Events logs/p' | while read -r a b rest; do
    case $a in
      Pid:) p=$b ;;
      non-secure-codec/video-codec*) [ -d /proc/$p ] && echo $p ;;
    esac
  done | grep -c .
}
clicked() { if [ -e $OUT/click ]; then echo no; else echo yes; fi; }

N=0; for s in $ORDER; do N=$((N + 1)); done
pick() {
  want=$(( $1 % N )); i=0
  for s in $ORDER; do [ $i = $want ] && { echo $s; return; }; i=$((i + 1)); done
}

VISIT=${VISIT:-2}
echo "t,level,step,scenario,part" > $OUT/ticks.csv
echo "t,step,scenario,video_decoders,clicked" > $OUT/checks.csv

# Before the first drop the first scenario already runs, so the drop that
# opens step 0 comes after a load like the steps after it. Every visit,
# step 0's included, starts its app again at its first drop.
SCEN=$(pick 0)
start_scenario $SCEN
sample
LAST=$LEVEL
STEP=-1
CHECKED=1
STEP_T=$(now)
echo "$(now),$LEVEL,-1,$SCEN,-1" >> $OUT/ticks.csv

while [ ! -e $OUT/stop ]; do
  sleep $WAIT
  sample
  if [ "$LEVEL" -lt "$LAST" ]; then
    STEP=$((STEP + 1))
    LAST=$LEVEL
    if [ $STEP -ge $TICKS ]; then
      echo "$(now),$LEVEL,$STEP,end,-1" >> $OUT/ticks.csv
      break
    fi
    PART=$((STEP % VISIT))
    if [ $PART = 0 ]; then
      SCEN=$(pick $((STEP / VISIT)))
      start_scenario $SCEN
    fi
    echo "$(now),$LEVEL,$STEP,$SCEN,$PART" >> $OUT/ticks.csv
    STEP_T=$(now)
    CHECKED=0
  fi
  if [ $CHECKED = 0 ] && [ $(( $(now) - STEP_T )) -ge 40 ]; then
    echo "$(now),$STEP,$SCEN,$(decoders),$(clicked)" >> $OUT/checks.csv
    screencap -p $OUT/step$STEP.png
    CHECKED=1
  fi
done

stop_apps
rm -f $OUT/click
now > $OUT/done
