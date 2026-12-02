"""Survey123 header images for the BEACON public forms: EOP topo art, seal, title, tri-color band."""
from PIL import Image, ImageDraw, ImageFont
import os
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(D, '..', '..')
F = os.path.join(R, 'ios/FieldGuide/FieldGuide/Fonts/')
W, H, BAND = 1360, 240, 10
FORMS = {'volunteer': 'VOLUNTEER SIGN-UP', 'checkin': 'RESPONDER CHECK-IN', 'pod': 'POD DISTRIBUTION TALLY', 'family': 'FAMILY CHECK-IN', 'preplan': 'FIRE PREPLAN'}
src = Image.open(os.path.join(R, 'brand/topo/topo_2880x176.jpg')).convert('RGB')
bg = src.resize((int(src.width * H / src.height), H), Image.LANCZOS).crop((0, 0, W, H))
# darken the left behind the text
shade = Image.new('RGBA', (W, H)); sd = ImageDraw.Draw(shade)
for x in range(W): sd.line([(x, 0), (x, H)], fill=(14, 32, 51, int(235 * max(0, 1 - x / (W * 0.85)) + 60)))
seal = Image.open(os.path.join(R, 'seal.png')).convert('RGBA'); s = H - BAND - 36; seal = seal.resize((s, s), Image.LANCZOS)
big = ImageFont.truetype(F + 'BarlowCondensed-ExtraBold.ttf', 74); small = ImageFont.truetype(F + 'BarlowCondensed-SemiBold.ttf', 30)
for key, title in FORMS.items():
    im = bg.copy().convert('RGBA'); im.alpha_composite(shade); im.alpha_composite(seal, (24, 18))
    d = ImageDraw.Draw(im); x = 24 + s + 28
    d.text((x, 34), 'BOTETOURT COUNTY EMERGENCY MANAGEMENT', font=small, fill=(169, 184, 202))
    d.text((x, 70), title, font=big, fill=(255, 255, 255))
    d.text((x, 160), 'BEACON  ·  NO SIGN-IN NEEDED', font=small, fill=(253, 184, 51))
    t = W // 3; d.rectangle([0, H - BAND, t, H], fill=(208, 33, 41)); d.rectangle([t, H - BAND, 2 * t, H], fill=(253, 184, 51)); d.rectangle([2 * t, H - BAND, W, H], fill=(46, 49, 146))
    im.convert('RGB').save(os.path.join(D, 'survey_header_' + key + '.jpg'), quality=90)
