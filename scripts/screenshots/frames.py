# Made-up chat for the homepage's app screenshots: one dev-frames file per scene.
#   python scripts/screenshots/frames.py <out folder>
# Every name and line here is invented; keep it that way (AGENTS.md, Screenshots).
import json, os, sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

ME = 'ME {"nick":"Kettle","features":[]}'


def msg(nick, text, features=(), watching=None):
    o = {"nick": nick, "features": list(features), "timestamp": "$NOW", "data": text}
    if watching:
        o["watching"] = {"platform": watching[0], "id": watching[1]}
    return "MSG " + json.dumps(o).replace('"$NOW"', "$NOW")


def sub(nick, tier, streak, text, features=("subscriber",)):
    o = {"user": {"nick": nick, "features": list(features)}, "tier": tier, "tierLabel": "Tier " + "I" * tier,
         "streak": streak, "data": text, "timestamp": "$NOW", "uuid": f"demo-sub-{nick}"}
    return "SUBSCRIPTION " + json.dumps(o).replace('"$NOW"', "$NOW")


def donation(nick, cents, text):
    o = {"user": {"nick": nick, "features": []}, "amount": cents, "data": text, "timestamp": "$NOW", "uuid": f"demo-don-{nick}"}
    return "DONATION " + json.dumps(o).replace('"$NOW"', "$NOW")


# The everyday chat: a puzzle, tea, a sub and a donation, emotes.
MAIN = [
    msg("SleepyNarwhal", "the cat in the window is my favourite part FeelsGoodMan"),
    msg("OrbitalOtter", "anyone else still on that puzzle from yesterday?"),
    msg("Kettle", "yes, 300 pieces of blue sky to go"),
    msg("TeaLeafTom", "the sky part is always the worst PepeHands"),
    msg("QuietMarmot", "sort them by shape, it helps"),
    msg("SleepyNarwhal", "this playlist never misses"),
    msg("Pinecone42", "taking a break, back in 10"),
    sub("PaperLantern", 2, 6, "six months already widepeepoHappy"),
    msg("CactusJuice", "NODDERS NODDERS NODDERS"),
    msg("RainbowRay", "congrats PaperLantern", ("subscriber", "flair42")),
    msg("BeanCounter9", "tea or coffee, chat? I need a ruling"),
    donation("FennelFrond", 1000, "for the new mic"),
    msg("MoonPie", "tea after 3pm, that's the law"),
    msg("FennelFrond", "agreed, peppermint"),
    msg("TeaLeafTom", ">coffee after 3pm is a crime"),
    msg("QuietMarmot", "PepeLaugh"),
]

TITLES = [
    msg("PaperLantern", "the bunny short still holds up, the good part starts here https://youtu.be/aqz-KE-bpKQ?t=125"),
    msg("TeaLeafTom", "classic https://www.reddit.com/r/IAmA/comments/z1c9z/i_am_barack_obama_president_of_the_united_states/"),
    msg("OrbitalOtter", "where it all started https://x.com/jack/status/20"),
    msg("SleepyNarwhal", "studying to this today https://soundcloud.com/forss/flickermood"),
    msg("CactusJuice", "you know what this is https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8"),
    msg("BeanCounter9", "old but good https://vimeo.com/76979871"),
]

PICTURES = [
    msg("QuietMarmot", "sort them by shape, it helps"),
    msg("OrbitalOtter", "where it all started https://x.com/jack/status/20"),
    msg("SleepyNarwhal", "and a sleepy one https://raw.githubusercontent.com/StrawWaffle/glorp/main/art/glorp-sleeping.png"),
    msg("MoonPie", "the zzz got me widepeepoHappy"),
]

CARDS = [
    msg("QuietMarmot", "good evening chat"),
    msg("PaperLantern", "Kettle are you joining the movie night vote"),
    msg("Kettle", "PaperLantern yes, after this song"),
    msg("pinecone42", "this one for the trailer night https://youtu.be/aqz-KE-bpKQ?t=42"),
    msg("FennelFrond", "found the short we talked about https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4"),
]

# Chat split between streams: some watch a chess stream instead.
ELSE = ("youtube", "chesscafe")
OTHERS = [
    msg("SleepyNarwhal", "the cat in the window is my favourite part"),
    msg("CactusJuice", "what opening was that?", watching=ELSE),
    msg("PaperLantern", "the snow outside matches the stream perfectly"),
    msg("BeanCounter9", "Queen's Gambit, declined", watching=ELSE),
    msg("QuietMarmot", "sort them by shape, it helps"),
    msg("FennelFrond", "he's thinking for so long PepeLaugh", watching=ELSE),
    msg("MoonPie", "tea after 3pm, that's the law"),
    msg("Pinecone42", "checkmate in three, calling it", watching=ELSE),
    msg("OrbitalOtter", "Kettle are you still on that puzzle from yesterday?"),
    msg("Kettle", "yes, 300 pieces of blue sky to go"),
    msg("TeaLeafTom", "resigned! good game", watching=ELSE),
    msg("SleepyNarwhal", "sort them by shape, it helps"),
]

scenes = {"main": MAIN, "titles": MAIN[:3] + TITLES, "pictures": MAIN[:6] + PICTURES, "cards": MAIN[:4] + CARDS,
          "others": OTHERS}
for name, lines in scenes.items():
    with open(os.path.join(out, name), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(["sleep 2500", ME] + lines) + "\n")
print("scenes:", ", ".join(scenes))
