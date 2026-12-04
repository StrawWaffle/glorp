#!/usr/bin/env bash
# app.sh <cases.json> <times.json> <outdir>: plays every case into the dev build on a device with
# the emote clock frozen, 12 lines per case at the site's moments, and saves a screenshot per case,
# plus rows.json: where the last case's 12 lines are on the screen (from the accessibility tree,
# `uiautomator dump`) and the screen's size and density, for sheets.py.
# Uses the one device adb sees, or the one ANDROID_SERIAL names; any screen, either way round.
set -u
PKG=io.github.strawwaffle.glorp.dev
cases=$1; times=$2; out=$3
GAP=${GAP:-5000}
mkdir -p "$out"
X=$(( $(adb shell date +%s | tr -d '\r') * 1000 - 20000 ))
python - "$cases" "$times" "$X" "$GAP" > "$out/frames" <<'EOF'
import json, sys
cases = json.load(open(sys.argv[1])); times = json.load(open(sys.argv[2])); X = int(sys.argv[3]); gap = sys.argv[4]
for c, t in zip(cases, times):
    for k, ms in enumerate(t['times']):
        msg = {"nick": f"t{k}", "features": c['features'], "timestamp": X - ms, "data": f"{c['text']} {k}"}
        # Tier 5 for every line: chat draws an emote above the sender's tier
        # (BUTTSTINY's 5) as text, and site.py draws every word as an emote.
        msg["subscription"] = {"tier": 5}
        print('MSG ' + json.dumps(msg))
    print('sleep ' + gap)
EOF
tr -d '\r' < "$out/frames" > "$out/frames.lf"
MSYS_NO_PATHCONV=1 adb push "$(cygpath -w "$out/frames.lf")" /sdcard/Android/data/$PKG/files/dev-frames >/dev/null
rm "$out/frames" "$out/frames.lf"
adb logcat -c
adb shell am start -S -n $PKG/io.github.strawwaffle.glorp.MainActivity --es emote-cdn https://r2cdn.destiny.gg --es emote-clock $X >/dev/null
for i in $(seq 1 40); do adb logcat -d | grep -q "Glorp chat: connected" && break; sleep 0.5; done
start=$(date +%s%N)
n=$(python -c "import json; print(len(json.load(open('$cases'))))")
for i in $(seq 0 $((n - 1))); do
  # Lines of case i arrive 2 s after connecting plus i gaps; look 2 s into its gap (pictures load on the first case).
  due=$(( start / 1000000 + 2000 + i * GAP + (i == 0 ? 3500 : 2500) ))
  now=$(( $(date +%s%N) / 1000000 ))
  [ $due -gt $now ] && sleep "$(python -c "print(($due - $now) / 1000)")"
  adb exec-out screencap -p > "$out/app-$(printf %03d $i).png"
done
# Where the lines are: read once, after the last case (nothing new arrives then).
# Rows are all one height, so the last case's tell where every case's are.
UI=/sdcard/emote-compare-ui.xml
for try in 1 2 3; do
  MSYS_NO_PATHCONV=1 adb shell uiautomator dump $UI >/dev/null 2>&1 && MSYS_NO_PATHCONV=1 adb exec-out cat $UI > "$out/ui.xml" && grep -q 'text="t11: ' "$out/ui.xml" && break
  sleep 1
done
MSYS_NO_PATHCONV=1 adb shell rm -f $UI
python - "$out/ui.xml" "$out/app-$(printf %03d $((n - 1))).png" "$(adb shell wm size)" "$(adb shell wm density)" > "$out/rows.json" <<'EOF'
import json, re, struct, sys
ui, shot, size, density = sys.argv[1:]
rows = {}
for m in re.finditer(r'<node [^>]*?text="t(\d+): [^"]*"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open(ui, encoding='utf-8').read()):
    k, box = int(m.group(1)), [int(v) for v in m.groups()[1:]]
    if k < 12 and (k not in rows or box[1] > rows[k][1]):
        rows[k] = box  # the lowest line of that name: the last case's
if len(rows) < 12:
    sys.exit(f'app.sh: found {len(rows)} of the 12 lines on the screen ({ui})')
w, h = struct.unpack('>II', open(shot, 'rb').read()[16:24])
dpi = [int(v) for v in re.findall(r'density: (\d+)', density)]
print(json.dumps({'rows': [rows[k] for k in range(12)], 'screen': [w, h], 'size': size.strip(),
                  'density': dpi[-1] / 160 if dpi else None}))
EOF
[ -s "$out/rows.json" ] || { echo "app.sh: no rows.json" >&2; exit 1; }
rm -f "$out/ui.xml"
echo done $n
