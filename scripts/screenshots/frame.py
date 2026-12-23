# Screen captures to homepage pictures: the status and navigation bars cut off, sized, WebP.
#   python scripts/screenshots/frame.py <kind> <in.png> <out.webp>
# kinds: phone (the Beam upright, 1080x2400 -> 540x1064), phone-wide (the Beam sideways ->
# 1080x465), tablet (sideways, 1920x1200 -> 1080x655), tablet-tall (upright -> 600x942).
import sys
from PIL import Image
kind, src, dst = sys.argv[1:4]
im = Image.open(src).convert("RGB")
w, h = im.size
if kind == "phone":
    im = im.crop((0, 128, w, 2256)).resize((540, 1064), Image.LANCZOS)
elif kind == "phone-wide":
    # sideways: the status bar along the top, the navigation bar down the right
    im = im.crop((0, 108, w - 144, h)).resize((1080, 465), Image.LANCZOS)
elif kind == "tablet":
    im = im.crop((0, 36, w, h)).resize((1080, 655), Image.LANCZOS)
elif kind == "tablet-tall":
    im = im.crop((0, 36, w, h)).resize((600, round(600 * (h - 36) / w)), Image.LANCZOS)
im.save(dst, "WEBP", quality=84, method=6)
print(dst, im.size)
