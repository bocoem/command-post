"""BEACON icon, family layout (Dec 2): the original BEACON broadcast symbol over topo lines, seal behind,
big BEACON wordmark and tri-color bar like the Field Guide / Stormwatch icons. Variant 'ridge' adds Blue Ridge layers."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import math, os, sys
S = 1024; GOLD = (253, 184, 51); RED = (208, 33, 41); IND = (46, 49, 146)
D = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(D, '..', '..', 'FieldGuide', 'FieldGuide', 'Fonts', 'BarlowCondensed-ExtraBold.ttf')
SEAL = os.path.join(D, '..', '..', '..', 'brand', 'seal_1000.png')
ridge_on = len(sys.argv) > 2 and sys.argv[2] == 'ridge'
def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im)
for y in range(S): d.line([(0, y), (S, y)], fill=lerp((22, 46, 74), (8, 19, 31), y / S))
lay = Image.new('RGBA', (S, S), (0, 0, 0, 0)); L = ImageDraw.Draw(lay)
# topo contours (gold, faint), centred off to the upper right like the original
cx0, cy0 = 640, 330
for k in range(1, 16):
    r = 40 + k * 46; pts = []
    for a in range(0, 361, 4):
        t = math.radians(a)
        rr = r * (1 + 0.16 * math.sin(3 * t + k * 0.4) + 0.08 * math.sin(5 * t - k * 0.7))
        pts.append((cx0 + rr * math.cos(t) * 1.15, cy0 + rr * math.sin(t)))
    L.line(pts, fill=GOLD + (34,), width=3)
im.paste(lay, (0, 0), lay); lay = Image.new('RGBA', (S, S), (0, 0, 0, 0)); L = ImageDraw.Draw(lay)
if ridge_on:
    def ridge(base, amp, ph, col):
        pts = [(x, base - amp * (0.6 * math.sin(x / 120 + ph) + 0.3 * math.sin(x / 47 + ph * 2) + 0.1 * math.sin(x / 19))) for x in range(-20, S + 30, 10)]
        L.polygon(pts + [(S + 30, S), (-20, S)], fill=col)
    ridge(600, 36, 1, (60, 74, 108, 255)); ridge(640, 30, 3, (40, 52, 92, 255)); ridge(678, 24, 5, (20, 34, 58, 255))
    # fade the ridges into the background toward the wordmark
    fade = Image.new('L', (S, S), 255); FD = ImageDraw.Draw(fade)
    for y in range(560, S): FD.line([(0, y), (S, y)], fill=int(255 * max(0.0, 1 - (y - 610) / 140)) if y > 610 else 255)
    lay.putalpha(ImageChops.multiply(lay.split()[3], fade))
    im.paste(lay, (0, 0), lay); lay = Image.new('RGBA', (S, S), (0, 0, 0, 0)); L = ImageDraw.Draw(lay)
    d = ImageDraw.Draw(im)
# broadcast symbol: dot + two arcs each side, gold with dark outline and glow
cx, cy = 512, 380
SR = 128  # the EM seal in the centre, in place of the dot
glow = Image.new('RGBA', (S, S), (0, 0, 0, 0)); G = ImageDraw.Draw(glow)
def sym(draw, col, extra):
    draw.ellipse([cx - SR - extra, cy - SR - extra, cx + SR + extra, cy + SR + extra], fill=col)
    for r, w in ((204, 44), (306, 46)):
        for a0, a1 in ((140, 220), (-40, 40)):
            draw.arc([cx - r - extra, cy - r - extra, cx + r + extra, cy + r + extra], a0, a1, fill=col, width=w + 2 * extra)
sym(G, GOLD + (120,), 14); glow = glow.filter(ImageFilter.GaussianBlur(22)); im.paste(glow, (0, 0), glow)
d = ImageDraw.Draw(im)
def caps(col, extra):
    for r, w in ((204, 44), (306, 46)):
        for a in (140, 220, -40, 40):
            t = math.radians(a); rc = r - w / 2; x, y = cx + rc * math.cos(t), cy + rc * math.sin(t); h = w / 2 + extra
            d.ellipse([x - h, y - h, x + h, y + h], fill=col)
sym(d, (14, 24, 36), 8); caps((14, 24, 36), 8); sym(d, GOLD, 0); caps(GOLD, 0)
seal = Image.open(SEAL).convert('RGBA')
# dark centre: the seal's red middle disc becomes Blue Ridge Navy (the sheaf, plow and book stay)
px = seal.load(); W, H = seal.size; c0, rad = W / 2, W * 0.205
for y in range(H):
    for x in range(W):
        if (x - c0) ** 2 + (y - H * 0.5) ** 2 < rad * rad:
            r_, g_, b_, a_ = px[x, y]
            if r_ > 120 and g_ < 95 and b_ < 95 and r_ > g_ * 1.8:
                k = min(1.0, (r_ - 120) / 80)
                px[x, y] = (int(r_ * (1 - k) + 14 * k), int(g_ * (1 - k) + 32 * k), int(b_ * (1 - k) + 51 * k), a_)
seal = seal.resize((2 * SR, 2 * SR), Image.LANCZOS)
m = Image.new('L', seal.size, 0); ImageDraw.Draw(m).ellipse([0, 0, 2 * SR - 1, 2 * SR - 1], fill=255)
seal.putalpha(ImageChops.multiply(seal.split()[3], m))
im.paste(seal, (cx - SR, cy - SR), seal)
# wordmark + tri bar
f = ImageFont.truetype(F, 200); w = d.textlength('BEACON', font=f)
d.text(((S - w) / 2, 708), 'BEACON', font=f, fill=(255, 255, 255))
bw, bh, by = 360, 20, 950
for i, col in enumerate((RED, GOLD, IND)):
    d.rectangle([S / 2 - bw / 2 + i * bw / 3, by, S / 2 - bw / 2 + (i + 1) * bw / 3, by + bh], fill=col)
im.save(sys.argv[1])
