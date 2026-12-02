"""Render the Fire Preplans app art (hero + home tiles) from HTML with headless Chrome.
Run from the repo root: python3 ops/preplan-app/art/render.py"""
import os, base64, asyncio
from playwright.async_api import async_playwright

R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(R, 'ios/FieldGuide/FieldGuide/Fonts/')
PATCH = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(R, 'patch.png'), 'rb').read()).decode()

def ff(name, file, weight):
    data = base64.b64encode(open(FONTS + file, 'rb').read()).decode()
    return f"@font-face{{font-family:'{name}';src:url(data:font/ttf;base64,{data}) format('truetype');font-weight:{weight}}}"

CSS = (ff('BC', 'BarlowCondensed-ExtraBold.ttf', 800) + ff('BC', 'BarlowCondensed-SemiBold.ttf', 600) +
       ff('B', 'Barlow-Regular.ttf', 400) + ff('B', 'Barlow-Medium.ttf', 500) + ff('B', 'Barlow-SemiBold.ttf', 600) + ff('B', 'Barlow-Bold.ttf', 700) +
       "*{box-sizing:border-box;margin:0}body{background:#0b1320;color:#fff;font-family:B,sans-serif;overflow:hidden}")

# ---------- building illustration (used on the hero) ----------
BUILDING = '''
<svg viewBox="0 0 640 420" width="640" height="420" xmlns="http://www.w3.org/2000/svg">
 <defs>
  <pattern id="g" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#1b2a42" stroke-width="1"/></pattern>
  <linearGradient id="roof" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22324d"/><stop offset="1" stop-color="#16233a"/></linearGradient>
 </defs>
 <rect x="0" y="0" width="640" height="420" fill="url(#g)" opacity=".9"/>
 <!-- parking / drive -->
 <path d="M40 360 L600 360" stroke="#2a3a55" stroke-width="26" stroke-linecap="round"/>
 <path d="M60 360 L580 360" stroke="#FDB833" stroke-width="2" stroke-dasharray="16 14" opacity=".7"/>
 <!-- building footprint (plan view) -->
 <rect x="150" y="90" width="340" height="200" rx="6" fill="url(#roof)" stroke="#FDB833" stroke-width="4"/>
 <rect x="370" y="90" width="120" height="110" fill="#1d2c46" stroke="#FDB833" stroke-width="2" stroke-dasharray="6 5"/>
 <path d="M150 190 H370" stroke="#2f4161" stroke-width="2"/>
 <!-- side labels -->
 <g font-family="BC" font-weight="800" font-size="30" text-anchor="middle">
  <circle cx="320" cy="318" r="20" fill="#C8102E"/><text x="320" y="329" fill="#fff">A</text>
  <circle cx="118" cy="190" r="20" fill="#FDB833"/><text x="118" y="201" fill="#0b1320">B</text>
  <circle cx="320" cy="62" r="20" fill="#FDB833"/><text x="320" y="73" fill="#0b1320">C</text>
  <circle cx="522" cy="190" r="20" fill="#FDB833"/><text x="522" y="201" fill="#0b1320">D</text>
 </g>
 <!-- front door -->
 <rect x="300" y="282" width="40" height="10" rx="2" fill="#fff"/>
 <!-- FDC -->
 <g transform="translate(206 296)"><rect x="-17" y="-17" width="34" height="34" rx="8" fill="#C8102E"/><text x="0" y="7" font-family="BC" font-weight="800" font-size="16" fill="#fff" text-anchor="middle">FDC</text></g>
 <!-- Knox -->
 <g transform="translate(262 296)"><rect x="-15" y="-15" width="30" height="30" rx="7" fill="#FDB833"/><path d="M-6 -2h12v9h-12zM-3 -2v-4a3 3 0 0 1 6 0v4" fill="none" stroke="#0b1320" stroke-width="2.4"/></g>
 <!-- riser -->
 <g transform="translate(420 260)"><rect x="-15" y="-15" width="30" height="30" rx="7" fill="#3D7BFF"/><text x="0" y="6" font-family="BC" font-weight="800" font-size="14" fill="#fff" text-anchor="middle">R</text></g>
 <!-- alarm panel -->
 <g transform="translate(372 260)"><rect x="-15" y="-15" width="30" height="30" rx="7" fill="#F28C28"/><text x="0" y="6" font-family="BC" font-weight="800" font-size="13" fill="#fff" text-anchor="middle">FACP</text></g>
 <!-- utilities -->
 <g transform="translate(470 120)"><rect x="-14" y="-14" width="28" height="28" rx="7" fill="#9AA9BD"/><path d="M2 -9l-7 11h6l-2 8 8-12h-6z" fill="#0b1320"/></g>
 <!-- hydrants -->
 <g fill="#C8102E" stroke="#fff" stroke-width="3"><circle cx="70" cy="330" r="11"/><circle cx="586" cy="330" r="11"/></g>
 <!-- hazmat diamond -->
 <g transform="translate(560 96) rotate(45)"><rect x="-17" y="-17" width="34" height="34" fill="#fff"/><rect x="-17" y="-17" width="17" height="17" fill="#C8102E"/><rect x="0" y="-17" width="17" height="17" fill="#FDB833"/><rect x="-17" y="0" width="17" height="17" fill="#3D7BFF"/></g>
</svg>'''

HERO = f'''<html><head><style>{CSS}
.w{{width:2400px;height:640px;position:relative;background:radial-gradient(circle at 78% 40%,#18284a 0,#0b1320 62%);overflow:hidden}}
.slash{{position:absolute;left:0;top:0;bottom:0;width:820px;background:#C8102E;clip-path:polygon(0 0,100% 0,82% 100%,0 100%);opacity:.96}}
.slash2{{position:absolute;left:700px;top:0;bottom:0;width:150px;background:#FDB833;clip-path:polygon(78% 0,100% 0,22% 100%,0 100%)}}
.patch{{position:absolute;left:150px;top:70px;height:500px;filter:drop-shadow(0 14px 26px rgba(0,0,0,.55))}}
.txt{{position:absolute;left:930px;top:120px;width:900px}}
.k{{font:600 34px BC;letter-spacing:6px;color:#FDB833}}
.t{{font:800 100px/0.98 BC;letter-spacing:1px;margin:16px 0 22px}}
.t i{{font-style:normal;color:#FDB833}}
.s{{font:500 34px/1.35 B;color:#c9d3e2;width:760px}}
.bld{{position:absolute;right:50px;top:96px;transform:scale(1.08);transform-origin:top right}}
.band{{position:absolute;left:0;right:0;bottom:0;height:12px;background:linear-gradient(90deg,#C8102E 0 60%,#FDB833 60%)}}
</style></head><body><div class="w"><div class="slash"></div><div class="slash2"></div><img class="patch" src="{PATCH}">
<div class="txt"><div class="k">BOTETOURT COUNTY FIRE &amp; EMS</div><div class="t">KNOW THE BUILDING<br><i>BEFORE THE CALL</i></div>
<div class="s">Walk it, map it, send it. An officer approves it, and it is on the Command Board when the tones drop.</div></div>
<div class="bld">{BUILDING}</div><div class="band"></div></div></body></html>'''

ICONS = {
 'new': '<path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M12 10v6M9 13h6"/>',
 'update': '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/><path d="M9 12l2 2 4-4"/>',
 'guide': '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M8 8h6M8 12h6M8 16h4"/>',
 'map': '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
}
TILES = [
 ('new', '#C8102E', 'NEW PREPLAN', 'Walk a building and build its preplan on the county map.', 'No sign-in'),
 ('update', '#FDB833', 'UPDATE A PREPLAN', 'Something changed? Start an update with the preplan ID.', 'No sign-in'),
 ('guide', '#3D7BFF', 'FIELD GUIDE', 'What to capture, sides A to D, NFPA 704 and fire flow.', 'Read before you walk'),
 ('map', '#2F8F4E', 'APPROVED PREPLANS', 'See every approved preplan on the Field map.', 'County sign-in'),
]

def tile(icon, color, title, sub, tag):
    dark = '#0b1320' if color == '#FDB833' else '#fff'
    return f'''<html><head><style>{CSS}
body{{background:#0b1320}}
.c{{width:900px;height:460px;position:relative;border-radius:34px;background:linear-gradient(160deg,#16233a,#0f1a2c);border:3px solid #22324d;overflow:hidden}}
.bar{{position:absolute;left:0;top:0;bottom:0;width:18px;background:{color}}}
.ic{{position:absolute;left:66px;top:62px;width:150px;height:150px;border-radius:34px;background:{color};display:flex;align-items:center;justify-content:center;box-shadow:0 14px 30px rgba(0,0,0,.4)}}
.ic svg{{width:92px;height:92px;fill:none;stroke:{dark};stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}}
.t{{position:absolute;left:66px;top:252px;font:800 70px/1 BC;letter-spacing:1.5px}}
.s{{position:absolute;left:66px;top:338px;width:700px;font:500 31px/1.3 B;color:#b9c5d6}}
.tag{{position:absolute;right:52px;top:66px;font:600 27px BC;letter-spacing:3px;color:{color if color!='#FDB833' else '#FDB833'};border:2px solid {color};border-radius:40px;padding:8px 22px}}
.ar{{position:absolute;right:52px;bottom:48px;width:76px;height:76px;border-radius:50%;background:#22324d;display:flex;align-items:center;justify-content:center}}
.ar svg{{width:40px;height:40px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}}
</style></head><body><div class="c"><div class="bar"></div><div class="ic"><svg viewBox="0 0 24 24">{ICONS[icon]}</svg></div>
<div class="tag">{tag.upper()}</div><div class="t">{title}</div><div class="s">{sub}</div>
<div class="ar"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div></div></body></html>'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width': 2400, 'height': 640})
        await pg.set_content(HERO); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(OUT, 'fe_hero.jpg'), type='jpeg', quality=88)
        for t in TILES:
            pg2 = await b.new_page(viewport={'width': 900, 'height': 460})
            await pg2.set_content(tile(*t)); await pg2.evaluate('document.fonts.ready'); await pg2.wait_for_timeout(300)
            await pg2.screenshot(path=os.path.join(OUT, f'tile_{t[0]}.png'), omit_background=True)
        await b.close()

asyncio.run(main())
