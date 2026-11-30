"""Preplans app icon (1024x1024), drawn 4x and scaled down. Same family as the Command Board / MCI icons:
navy background, a white sheet with a map of the building (footprint, sides A-D, FDC, hydrant, front-door star), gold lettering.
  python3 ios/shared/icons/make_pp_icon.py ios/Preplans/Preplans/Assets.xcassets/AppIcon.appiconset/icon-1024.png"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

S = 4
W = 1024 * S
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', '..', 'CommandBoard', 'CommandBoard', 'Fonts', 'BarlowCondensed-ExtraBold.ttf')
NAVY_T, NAVY_B = (19, 41, 72), (6, 14, 26)
GOLD, RED, INDIGO = (253, 184, 51), (208, 33, 41), (46, 49, 146)
PAPER, INK = (245, 243, 238), (14, 32, 51)
GRASS, ROAD, ROOF = (96, 122, 88), (205, 205, 198), (58, 66, 78)


def s(v): return int(round(v * S))
def box(x0, y0, x1, y1): return [s(x0), s(y0), s(x1), s(y1)]


bg = Image.new("RGB", (W, W)); px = ImageDraw.Draw(bg)
for y in range(W):
    t = y / (W - 1)
    px.line([(0, y), (W, y)], fill=tuple(int(NAVY_T[i] + (NAVY_B[i] - NAVY_T[i]) * t) for i in range(3)))
img = bg.convert("RGBA")

BX0, BY0, BX1, BY1, R = 150, 104, 874, 610, 46
sh = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(sh).rounded_rectangle(box(BX0 + 8, BY0 + 22, BX1 + 8, BY1 + 26), s(R), fill=(0, 0, 0, 150))
img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(s(18))))
d = ImageDraw.Draw(img)
d.rounded_rectangle(box(BX0, BY0, BX1, BY1), s(R), fill=PAPER)

# aerial map inside the sheet
MX0, MY0, MX1, MY1 = BX0 + 26, BY0 + 26, BX1 - 26, BY1 - 26
mask = Image.new("L", (W, W), 0)
ImageDraw.Draw(mask).rounded_rectangle(box(MX0, MY0, MX1, MY1), s(28), fill=255)
layer = Image.new("RGBA", (W, W), GRASS + (255,))
ld = ImageDraw.Draw(layer)
ld.line([(s(MX0 - 20), s(MY1 - 70)), (s(MX1 + 20), s(MY1 - 70))], fill=ROAD, width=s(54))           # street (side A)
ld.line([(s(MX0 + 70), s(MY1 - 60)), (s(MX0 + 70), s(MY0 - 20))], fill=ROAD, width=s(40))            # driveway
for i in range(9):                                                                                   # street dashes
    x = MX0 + 20 + i * 76
    ld.line([(s(x), s(MY1 - 70)), (s(x + 36), s(MY1 - 70))], fill=(250, 250, 245), width=s(6))
# building footprint (L shape), outlined in gold like the builder's traced outline
fp = [(260, 200), (690, 200), (690, 330), (520, 330), (520, 460), (260, 460)]
ld.polygon([(s(x), s(y)) for x, y in fp], fill=ROOF)
ld.line([(s(x), s(y)) for x, y in fp + fp[:1]], fill=GOLD, width=s(9), joint="curve")
img.paste(layer, (0, 0), mask)
d = ImageDraw.Draw(img)

font = lambda n: ImageFont.truetype(FONT, s(n))
def tag(x, y, t, fill, ink=(255, 255, 255), w=50, h=46):
    d.rounded_rectangle(box(x - w / 2, y - h / 2, x + w / 2, y + h / 2), s(10), fill=fill, outline=(255, 255, 255), width=s(4))
    d.text((s(x), s(y + 2)), t, font=font(38), fill=ink, anchor="mm")
# sides A-D
tag(450, 492, "A", INK); tag(232, 330, "B", INK); tag(470, 172, "C", INK); tag(722, 265, "D", INK)
# FDC and hydrant
tag(560, 392, "FDC", RED, w=96)
hx, hy = 770, 500
d.ellipse(box(hx - 26, hy - 26, hx + 26, hy + 26), fill=RED, outline=(255, 255, 255), width=s(5))
d.rectangle(box(hx - 7, hy - 40, hx + 7, hy - 22), fill=RED)
# front door star pin
def star(cx, cy, r1, r2, n=5):
    return [(s(cx + (r1 if i % 2 == 0 else r2) * math.sin(math.pi * i / n)), s(cy - (r1 if i % 2 == 0 else r2) * math.cos(math.pi * i / n))) for i in range(2 * n)]
cx, cy = 318, 452
d.ellipse(box(cx - 42, cy - 42, cx + 42, cy + 42), fill=GOLD, outline=INK, width=s(6))
d.polygon(star(cx, cy + 3, 27, 11), fill=INK)

def text_center(t, size, y, fill, track=0):
    f = font(size); ws = [d.textlength(ch, font=f) for ch in t]
    x = (W - sum(ws) - s(track) * (len(t) - 1)) / 2
    for ch, w in zip(t, ws):
        d.text((x, s(y)), ch, font=f, fill=fill, anchor="ls"); x += w + s(track)

text_center("PREPLANS", 196, 838, GOLD, track=4)
text_center("FIRE & EMS", 92, 944, (255, 255, 255), track=26)
img.convert("RGB").resize((1024, 1024), Image.LANCZOS).save(sys.argv[1] if len(sys.argv) > 1 else "pp_icon_1024.png")
print("saved")
