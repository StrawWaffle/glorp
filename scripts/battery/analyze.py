#!/usr/bin/env python3
"""Battery results: one row per percent step, then a summary per scenario.

    python scripts/battery/analyze.py [results dir]

For each session folder (results/S###-*/<device>/) it reads ticks.csv,
samples.csv and checks.csv, and counts destiny.gg chat's messages per second
over the session (cached as results/<session>/chat.json), so each step carries
how busy chat was. The count comes from our own archive (dgg-archive's
/chat/dvr, $CHAT_LOG_URL, default http://homeserver:8791/chat/dvr), or from
vyneer's log when the archive's hot store hasn't caught up (it runs ~40 min
behind) or can't be reached. Writes results/steps.csv and results/summary.md.

A step is the time between two percent drops, so its rate is 1 % over its
length: 3600 / seconds = % per hour. A visit to a scenario is VISIT steps
(2): the first ("warm") takes the app's start-up and the battery reading
catching up after the scenario before; the summary counts the last
("steady"). Steps marked bad (no video decoder in a stream scenario, or one
in a chat-only one) are listed but left out of the summary.
"""
import csv
import struct
import json
import os
import statistics as st
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "results"
STREAM = ("-kick", "-yt", "-twitch", "-rumble")


def rows(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


OURS = os.environ.get("CHAT_LOG_URL", "http://homeserver:8791/chat/dvr")
VYNEER = "https://vyneer.me/tools/logs"


def fetch_counts(base, start, end):
    """Messages per unix second, in windows of at most 6 hours (the archive's limit)."""
    iso = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    out = {}
    t = start
    while t < end:
        u = min(end, t + 6 * 3600)
        req = urllib.request.Request(f"{base}?from={iso(t)}&to={iso(u)}", headers={"User-Agent": "glorp-battery-test"})
        with urllib.request.urlopen(req, timeout=120) as r:
            for k, v in json.load(r).items():
                out[k] = out.get(k, 0) + len(v)
        t = u
    return out


def chat_times(session_dir, start, end):
    # One cache per session, over every device's span (the devices end hours apart).
    spans = []
    for d in session_dir.iterdir():
        if (d / "ticks.csv").exists():
            t = rows(d / "ticks.csv")
            spans += [int(t[0]["t"]), int(t[-1]["t"])]
    start, end = min(spans + [start]), max(spans + [end])
    cache = session_dir / "chat.json"
    if cache.exists():
        saved = json.loads(cache.read_text())
        data = saved["counts"]
        if saved.get("span", [start, end])[1] < end:  # an older, shorter fetch
            cache.unlink()
            return chat_times(session_dir, start, end)
    else:
        start, end = start - 60, end + 60
        source = None
        try:
            with urllib.request.urlopen(OURS.rsplit("/chat/", 1)[0] + "/hot/health", timeout=30) as r:
                newest = datetime.fromisoformat(json.load(r)["newest"].replace("Z", "+00:00")).timestamp()
            if newest >= end:
                data, source = fetch_counts(OURS, start, end), "dgg-archive"
        except OSError:
            pass
        if source is None:
            data, source = fetch_counts(VYNEER, start, end), "vyneer"
        cache.write_text(json.dumps({"source": source, "span": [start, end], "counts": data}))
    return {int(k): n for k, n in data.items()}


def orientation(png):
    """landscape or portrait, from the step's screenshot (PNG header), else ''."""
    try:
        w, h = struct.unpack(">II", png.read_bytes()[16:24])
    except (OSError, struct.error):
        return ""
    return "landscape" if w > h else "portrait"


def steps_of(session_dir, dev_dir):
    ticks = rows(dev_dir / "ticks.csv")
    samples = rows(dev_dir / "samples.csv")
    checks = {r["step"]: r for r in rows(dev_dir / "checks.csv")}
    has_current = "current_ma" in (samples[0] if samples else {})
    t0, t1 = int(ticks[0]["t"]), int(ticks[-1]["t"])
    chat = chat_times(session_dir, t0, t1)
    out = []
    for a, b in zip(ticks, ticks[1:]):
        if int(a["step"]) < 0:
            continue
        s, e = int(a["t"]), int(b["t"])
        scen = a["scenario"]
        win = [r for r in samples if s <= int(r["t"]) < e]
        part = int(a.get("part", 0))
        last_part = part == max(int(t.get("part", 0)) for t in ticks)
        row = {
            "session": session_dir.name, "device": dev_dir.name, "step": a["step"],
            "scenario": scen, "part": "steady" if last_part else "warm", "level": a["level"], "start": s, "seconds": e - s,
            "pct_per_hour": round(3600 / (e - s), 3) if e > s else "",
            "chat_per_min": round(sum(n for t, n in chat.items() if s <= t < e) / ((e - s) / 60), 1) if e > s else "",
            "temp_c": round(st.mean(int(r.get("temp_dc") or 0) for r in win) / 10, 1) if win else "",
        }
        if has_current and win:
            ma = [abs(int(r["current_ma"])) for r in win]
            mw = [abs(int(r["current_ma"])) * int(r["voltage_uv"]) / 1e6 for r in win]
            row["mean_ma"] = round(st.mean(ma), 1)
            row["mean_mw"] = round(st.mean(mw), 1)
        c = checks.get(a["step"])
        dec = int(c["video_decoders"]) if c else None
        want = scen.endswith(STREAM)
        row["video_decoders"] = "" if dec is None else dec
        row["ok"] = "no check" if dec is None else ("yes" if (dec > 0) == want else "NO")
        row["orientation"] = orientation(dev_dir / f"step{a['step']}.png")
        out.append(row)
    return out


def main():
    all_steps = []
    for session_dir in sorted(p for p in ROOT.glob("S*") if p.is_dir()):
        for dev_dir in sorted(p for p in session_dir.iterdir() if (p / "ticks.csv").exists()):
            all_steps += steps_of(session_dir, dev_dir)
    if not all_steps:
        print("no results yet")
        return
    # The home screen is the home screen whichever way the device is held (the
    # Beam's is always portrait): base steps go with the device's usual way.
    for dev in {s["device"] for s in all_steps}:
        ways = [s["orientation"] for s in all_steps if s["device"] == dev and s["scenario"] != "base" and s["orientation"]]
        if ways:
            usual = max(set(ways), key=ways.count)
            for s in all_steps:
                if s["device"] == dev and s["scenario"] == "base":
                    s["orientation"] = usual
    keys = ["session", "device", "step", "scenario", "part", "level", "start", "seconds", "pct_per_hour",
            "mean_ma", "mean_mw", "chat_per_min", "temp_c", "video_decoders", "ok", "orientation"]
    with open(ROOT / "steps.csv", "w", newline="") as f:
        w = csv.DictWriter(f, keys, extrasaction="ignore")
        w.writeheader()
        w.writerows(all_steps)

    lines = ["# Battery results", "",
             "Per device and scenario, over the steady steps (the second of each visit) that",
             "passed the playback check. Warm %/h: the first steps of the visits, start-up included.",
             "%/h: battery percent per hour (1 % over the step's length). mW: the tablet's",
             "measured mean draw. Chat: messages per minute in destiny.gg chat during the steps.",
             "A device's steps in another orientation (from each step's screenshot) get a table",
             "of their own: the apps lay out differently, so they aren't the same test.", ""]
    groups = sorted({(s["device"], s["orientation"]) for s in all_steps})
    for dev_o in groups:
        dev = dev_o[0] + (f", {dev_o[1]}" if dev_o[1] and len([g for g in groups if g[0] == dev_o[0]]) > 1 else "")
        ds = [s for s in all_steps if (s["device"], s["orientation"]) == dev_o]
        bad = [s for s in ds if s["ok"] == "NO"]
        warm = {}
        for s in ds:
            if s["part"] == "warm" and s["ok"] != "NO" and s["pct_per_hour"] != "":
                warm.setdefault(s["scenario"], []).append(s["pct_per_hour"])
        good = [s for s in ds if s["ok"] != "NO" and s["part"] == "steady"]
        lines += [f"## {dev}", "",
                  "| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |",
                  "|---|---|---|---|---|---|---|"]
        for scen in dict.fromkeys(s["scenario"] for s in sorted(good, key=lambda s: s["scenario"])):
            ss = [s for s in good if s["scenario"] == scen]
            r = [s["pct_per_hour"] for s in ss if s["pct_per_hour"] != ""]
            mw = [s["mean_mw"] for s in ss if "mean_mw" in s]
            chat = [s["chat_per_min"] for s in ss if s["chat_per_min"] != ""]
            q = st.quantiles(r, n=4) if len(r) >= 4 else None
            lines.append(f"| {scen} | {len(ss)} | {st.median(r):.2f} | "
                         f"{f'{q[0]:.2f}-{q[2]:.2f}' if q else '-'} | "
                         f"{f'{st.median(mw):.0f}' if mw else '-'} | {f'{st.median(chat):.0f}' if chat else '-'} | "
                         f"{f'{st.median(warm[scen]):.2f}' if warm.get(scen) else '-'} |")
        if bad:
            lines += ["", f"Left out (playback check failed): {len(bad)} steps: " +
                      ", ".join(f"{s['session']} step {s['step']} {s['scenario']}" for s in bad)]
        lines.append("")
    (ROOT / "summary.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
