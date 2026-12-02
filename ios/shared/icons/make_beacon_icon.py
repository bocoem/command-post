"""BEACON app icon: navy field, a gold beacon with light rays over the seal-style ring, tri-color band, BEACON wordmark."""
from PIL import Image, ImageDraw, ImageFont
import math, os, sys
S = 1024; NAVY = (14, 32, 51); GOLD = (253, 184, 51); RED = (208, 33, 41); IND = (46, 49, 146); WHITE = (255, 255, 255)
F = os.path.join(os.path.dirname(__file__), '..', '..', 'FieldGuide', 'FieldGuide', 'Fonts', 'BarlowCondensed-ExtraBold.ttf')
im = Image.new('RGB', (S, S), NAVY); d = ImageDraw.Draw(im, 'RGBA')
cx, cy = S // 2, 318
# light rays
for a in range(-70, 71, 20):
    r = math.radians(a - 90); w = math.radians(7)
    pts = [(cx, cy - 40), (cx + 900 * math.cos(r - w), cy - 40 + 900 * math.sin(r - w)), (cx + 900 * math.cos(r + w), cy - 40 + 900 * math.sin(r + w))]
    d.polygon(pts, fill=(253, 184, 51, 46))
# glow
for i in range(14, 0, -1):
    rr = 40 + i * 12; d.ellipse([cx - rr, cy - 40 - rr, cx + rr, cy - 40 + rr], fill=(253, 184, 51, 10))
# tower
d.polygon([(cx - 70, 640), (cx + 70, 640), (cx + 44, 330), (cx - 44, 330)], fill=WHITE)
for y0 in (400, 500, 590):
    d.polygon([(cx - 44 - (y0 - 330) * 26 / 310 , y0), (cx + 44 + (y0 - 330) * 26 / 310, y0), (cx + 44 + (y0 + 34 - 330) * 26 / 310, y0 + 34), (cx - 44 - (y0 + 34 - 330) * 26 / 310, y0 + 34)], fill=RED)
d.rectangle([cx - 62, 300, cx + 62, 330], fill=NAVY)
d.rounded_rectangle([cx - 50, 250, cx + 50, 305], radius=10, fill=GOLD)
d.polygon([(cx - 64, 252), (cx + 64, 252), (cx, 196)], fill=WHITE)
d.rectangle([cx - 110, 636, cx + 110, 660], fill=WHITE)
# wordmark
f = ImageFont.truetype(F, 190)
w = d.textlength('BEACON', font=f); d.text(((S - w) / 2, 690), 'BEACON', font=f, fill=WHITE)
# tri bar
t = S // 3; d.rectangle([0, S - 64, t, S], fill=RED); d.rectangle([t, S - 64, 2 * t, S], fill=GOLD); d.rectangle([2 * t, S - 64, S, S], fill=IND)
im.save(sys.argv[1] if len(sys.argv) > 1 else 'icon-1024.png')
