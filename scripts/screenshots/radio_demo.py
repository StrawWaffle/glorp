# Made-up DGG Radio, chat log (Glorp API, polecat.me) and chat data for the home page's app screenshots.
# Writes art/*.png, dev-answers.json and dev-frames into the folder given.
import json, sys, os, random, math, time
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
os.makedirs(os.path.join(out, "art"), exist_ok=True)
DIR = "file:///storage/emulated/0/Android/data/io.github.strawwaffle.glorp.dev/files/art/"
random.seed(7)

PALETTES = [
    ((255, 122, 89), (122, 44, 191)), ((44, 168, 201), (18, 35, 92)), ((240, 200, 70), (200, 60, 90)),
    ((90, 200, 140), (20, 70, 80)), ((250, 160, 200), (70, 60, 160)), ((255, 210, 150), (230, 90, 40)),
    ((140, 120, 240), (30, 20, 60)), ((120, 220, 230), (40, 120, 90)),
]
for n, (a, b) in enumerate(PALETTES):
    im = Image.new("RGB", (300, 300))
    d = ImageDraw.Draw(im)
    for y in range(300):
        t = y / 299
        d.line([(0, y), (300, y)], fill=tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3)))
    for k in range(5):
        r = random.randint(30, 110)
        x, y = random.randint(0, 300), random.randint(0, 300)
        c = tuple(min(255, int(v * 1.15)) for v in (a if k % 2 else b))
        d.ellipse([x - r, y - r, x + r, y + r], outline=c, width=random.randint(3, 9))
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    im.save(os.path.join(out, "art", f"{n}.png"))

now = datetime.now(timezone.utc)
ms = int(now.timestamp() * 1000)
iso = lambda t: datetime.fromtimestamp(t / 1000, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

TRACKS = [
    ("Paper Lanterns", "Harbor Lights", 214), ("Static Bloom", "The Quiet Hours", 198), ("Low Tide", "Marrow Bay", 242),
    ("Glass Orchard", "Ottoline", 187), ("Night Bus Home", "Velvet Signal", 226), ("Copper Sky", "Fennel & Frond", 205),
    ("Slow Comet", "Little Lighthouse", 251), ("Sunday Static", "Pine Radio", 176), ("Tin Roof Rain", "Juniper Hall", 233),
    ("Afterglow Avenue", "Neon Pines", 219), ("Small Hours", "The Kettle Club", 192), ("Driftwood", "Saltmarsh", 244),
]
PEOPLE = ["MoonPie", "Acorn", "pinecone42", "zebra", "Kettle", "QuietMarmot", "PaperLantern", "FennelFrond"]

def media(i):
    t, a, d = TRACKS[i % len(TRACKS)]
    return {"id": f"m{i}", "provider": "soundcloud" if i % 4 == 3 else "youtube", "providerMediaId": f"demo{i}",
            "providerArtistId": "x", "canonicalUrl": "", "title": t, "artist": a, "durationSeconds": d,
            "thumbnailUrl": DIR + f"{i % len(PALETTES)}.png"}

def user(n):
    return {"id": "u-" + n.lower(), "username": n, "avatarUrl": None, "role": "listener", "team": None, "flair": None, "topEmote": None}

def item(i, who, started=None, up=0, down=0, status="queued"):
    return {"id": f"q{i}", "media": media(i), "requestedBy": user(who), "status": status, "requestedAt": iso(ms - 3600000),
            "startedAt": iso(started) if started else None, "upvotes": up, "downvotes": down, "myVote": 0}

current = item(0, "MoonPie", started=ms - 72_000, up=6, down=1, status="playing")
queue = [dict(item(i, PEOPLE[i % 5]), away=(i == 4)) for i in range(1, 13)]
snapshot = {
    "station": {"slug": "main", "name": "DGG Radio", "owner": None}, "serverTime": iso(ms), "revision": 100, "onAir": True,
    "listenerCount": 9, "listeners": {"count": 9, "site": 8, "stream": 1, "nicks": ["Acorn", "MoonPie", "pinecone42"], "watching": ["zebra"]},
    "me": None, "myStationRole": None, "tunedStation": None, "inQueue": False, "queueNotice": None, "addingJob": None,
    "current": current, "previous": None, "currentGenres": None, "queue": queue, "stillHere": None, "myQueue": [], "myNotices": [],
    "settings": {"maxDurationSeconds": 480}, "durationLimit": {"seconds": 480, "people": 11}, "rules": [], "editableRuleIds": [], "selectorStats": [],
}
past, t = [], ms - 72_000
for i in range(1, 21):
    m = media(i + 3)
    t -= m["durationSeconds"] * 1000
    e = item(i + 3, PEOPLE[(i + 2) % 6], started=t, up=random.randint(0, 7), down=random.randint(0, 1), status="played")
    e["id"] = f"h{i}"
    past.append(e)

R = "radio-api.strawwaffle.dev"
# polecat.me: mentions of Kettle, and the chat around one of them.
T = ms - 40 * 60_000
def pl(i, at, nick, text, flairs=""):
    return {"id": i, "date": at, "nick": nick, "flairs": flairs, "text": text}
mentions = [
    pl(901, T, "MoonPie", "Kettle did you hear the new Harbor Lights track? it's on the radio queue"),
    pl(902, T - 3_600_000, "Acorn", "Kettle the kettle club is a real band now"),
    pl(903, T - 7_200_000, "pinecone42", "@Kettle good morning"),
    pl(904, T - 86_400_000, "zebra", "Kettle what did you think of the stream"),
]
around = [
    pl(800, T - 300_000, "QuietMarmot", "anyone up for the movie night vote later"),
    pl(801, T - 240_000, "Kettle", "MoonPie which station are you on"),
    pl(802, T - 180_000, "PaperLantern", "the main one has a long queue today"),
    pl(803, T - 120_000, "MoonPie", "Kettle main, with headphones on"),
    pl(804, T - 60_000, "FennelFrond", "this chat is cosy today"),
    pl(901, T, "MoonPie", "Kettle did you hear the new Harbor Lights track? it's on the radio queue"),
    pl(805, T + 40_000, "Kettle", "MoonPie not yet, listening now"),
    pl(806, T + 90_000, "Acorn", "Harbor Lights is so good"),
    pl(807, T + 150_000, "MoonPie", "Kettle told you"),
    pl(808, T + 200_000, "zebra", "adding it to my playlist"),
    pl(809, T + 260_000, "Kettle", "MoonPie it's lovely, thanks"),
]
pair = [l for l in around if l["nick"] in ("Kettle", "MoonPie") and (("Kettle" in l["text"]) or ("MoonPie" in l["text"]))]

answers = {
    f"{R}/api/stations": {"stations": [
        {"slug": "main", "name": "DGG Radio", "owner": None, "onAir": True, "listenerCount": 9, "nowPlaying": {"title": "Paper Lanterns", "artist": "Harbor Lights"}, "streamChannel": {"platform": "kick", "id": "dggjams"}},
        {"slug": "latenight", "name": "Late Night", "owner": "Acorn", "onAir": True, "listenerCount": 3, "nowPlaying": {"title": "Slow Comet", "artist": "Little Lighthouse"}, "streamChannel": None},
    ]},
    f"{R}/api/stations/main/revision": {"revision": 100, "listeners": {"count": 9, "tag": "demo"}},
    f"{R}/api/stations/main/listeners": {"count": 9, "site": 8, "stream": 1, "nicks": ["Acorn", "MoonPie", "pinecone42"], "watching": ["zebra"]},
    f"{R}/api/stations/main": snapshot,
    f"{R}/api/history": {"entries": past, "total": len(past)},
    "polecat.me/api/mentions/Kettle": mentions,
    # The Glorp API's chat logs (StrawWaffle's archive), which the app asks first.
    "/mentions?nick=Kettle": {"mentions": [dict(l, at=l["date"], flairs=[]) for l in mentions], "windowFrom": 0},
    "/convo?": {"messages": [dict(l, at=l["date"], flairs=[]) for l in around], "next": None},
    "users=MoonPie%2CKettle": {"messages": [dict(l, at=l["date"], flairs=[]) for l in pair], "next": None},
    "polecat.me/api/convo_range?users=": {"messages": around, "next_after_id": None},
    "polecat.me/api/convo_range?users=MoonPie,Kettle": {"messages": pair, "next_after_id": None},
}
json.dump(answers, open(os.path.join(out, "dev-answers.json"), "w", encoding="utf-8"))

def msg(nick, text, watching=None):
    o = {"nick": nick, "features": [], "timestamp": "$NOW", "data": text}
    if watching: o["watching"] = {"platform": watching[0], "id": watching[1]}
    return "MSG " + json.dumps(o).replace('"$NOW"', "$NOW")
frames = [
    "sleep 1500",
    msg("QuietMarmot", "good evening chat"),
    msg("Acorn", "the radio has a great queue tonight", ("kick", "dggjams")),
    msg("MoonPie", "Paper Lanterns is on, so cosy", ("kick", "dggjams")),
    msg("pinecone42", "this one for the trailer night https://youtu.be/aqz-KE-bpKQ?t=42"),
    msg("FennelFrond", "found the short we talked about https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4"),
    msg("zebra", "listening on the stream, sounds great", ("kick", "dggjams")),
    msg("PaperLantern", "Kettle are you joining the movie night vote"),
    msg("Kettle", "PaperLantern yes, after this song"),
]
open(os.path.join(out, "dev-frames"), "w", encoding="utf-8").write("\n".join(frames) + "\n")
print("ok", len(answers), "answers,", len(frames), "frames")
