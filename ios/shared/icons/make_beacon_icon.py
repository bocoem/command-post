"""BEACON app icon (Dec 2, 2026): Blue Ridge layers in a round badge, a gold beacon on the high peak sending out
signal arcs, faint topo lines in the sky; big BEACON wordmark and the tri-color bar, like the Field Guide icon."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, os, sys, random
S = 1024
NAVY = (14, 32, 51); DEEP = (8, 19, 31); GOLD = (253, 184, 51); RED = (208, 33, 41); IND = (46, 49, 146)
F = os.path.join(os.path.dirname(__file__), '..', '..', 'FieldGuide', 'FieldGuide', 'Fonts', 'BarlowCondensed-ExtraBold.ttf')

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

im = Image.new('RGB', (S, S))
d = ImageDraw.Draw(im)
for y in range(S): d.line([(0, y), (S, y)], fill=lerp((20, 44, 70), DEEP, y / S))

# ---- round badge ----
cx, cy, R = 512, 390, 300
badge = Image.new('RGBA', (S, S), (0, 0, 0, 0)); b = ImageDraw.Draw(badge)
for y in range(cy - R, cy + R):  # sky: dusk navy to slate glow at the horizon
    t = (y - (cy - R)) / (2 * R)
    b.line([(0, y), (S, y)], fill=lerp((16, 36, 60), (58, 72, 104), t) + (255,))
# faint topo contour lines in the sky
random.seed(7)
for k in range(9):
    yy = cy - R + 40 + k * 26
    pts = [(x, yy + 10 * math.sin(x / 70 + k) + 6 * math.sin(x / 23 + k * 2)) for x in range(cx - R, cx + R + 10, 10)]
    b.line(pts, fill=(201, 212, 226, 34), width=3)

def ridge(base, amp, seed, col, peak=None):
    random.seed(seed); pts = []
    for x in range(cx - R - 20, cx + R + 30, 12):
        y = base - amp * (0.55 * math.sin((x - cx) / 95 + seed) + 0.3 * math.sin((x - cx) / 41 + seed * 2) + 0.15 * math.sin((x - cx) / 17))
        if peak:
            px, ph, pw = peak
            y -= ph * math.exp(-((x - px) / pw) ** 2)
        pts.append((x, y))
    b.polygon(pts + [(cx + R + 30, cy + R + 20), (cx - R - 20, cy + R + 20)], fill=col)
    return pts

PEAK_X = cx + 40
ridge(cy + 30, 40, 1, (84, 100, 134, 255))                                # far ridge, haze
far = ridge(cy + 95, 44, 3, (56, 64, 132, 255), peak=(PEAK_X, 95, 150))   # indigo ridge with the high point
ridge(cy + 165, 36, 5, (34, 48, 92, 255))                                # mid ridge
ridge(cy + 230, 26, 9, (20, 34, 60, 255))                                # near ridge
ridge(cy + 278, 18, 11, (12, 26, 42, 255))                               # nearest ridge, navy
# peak point
py = min(p[1] for p in far if abs(p[0] - PEAK_X) < 40)
# signal arcs from the beacon
for i, r in enumerate((60, 105, 150)):
    a = 255 - i * 60
    b.arc([PEAK_X - r, py - r, PEAK_X + r, py + r], 205, 335, fill=GOLD + (a,), width=14 - i * 2)
# beacon light with glow
glow = Image.new('RGBA', (S, S), (0, 0, 0, 0)); g = ImageDraw.Draw(glow)
g.ellipse([PEAK_X - 46, py - 46, PEAK_X + 46, py + 46], fill=GOLD + (150,))
glow = glow.filter(ImageFilter.GaussianBlur(18))
badge.alpha_composite(glow)
b = ImageDraw.Draw(badge)
b.ellipse([PEAK_X - 20, py - 20, PEAK_X + 20, py + 20], fill=(255, 226, 150, 255))
b.ellipse([PEAK_X - 12, py - 12, PEAK_X + 12, py + 12], fill=(255, 255, 255, 255))
# clip to circle
mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse([cx - R, cy - R, cx + R, cy + R], fill=255)
im.paste(badge, (0, 0), Image.composite(badge.split()[3], Image.new('L', (S, S), 0), mask))
d = ImageDraw.Draw(im)
# ring: red / gold / indigo thirds, like the seal ring and the tri-bar
for i, col in enumerate((RED, GOLD, IND)):
    d.arc([cx - R - 4, cy - R - 4, cx + R + 4, cy + R + 4], 150 + i * 120, 270 + i * 120, fill=col, width=18)

# ---- wordmark + tri bar ----
f = ImageFont.truetype(F, 200)
w = d.textlength('BEACON', font=f)
d.text(((S - w) / 2, 708), 'BEACON', font=f, fill=(255, 255, 255))
bw, bh, by = 360, 20, 950
for i, col in enumerate((RED, GOLD, IND)):
    d.rectangle([S / 2 - bw / 2 + i * bw / 3, by, S / 2 - bw / 2 + (i + 1) * bw / 3, by + bh], fill=col)
im.save(sys.argv[1] if len(sys.argv) > 1 else 'icon-1024.png')
