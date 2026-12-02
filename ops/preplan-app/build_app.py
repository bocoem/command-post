"""Fire Preplans app (Experience Builder), iPad-first, Fire & EMS branding.
Builds pp_app.json from the header/theme already in pp_app.json (made by build_exb.py) plus the pages below.
Run from ops/preplan-app: python3 build_app.py"""
import json, copy

c = json.load(open('pp_app.json'))
W, L = c['widgets'], c['layouts']
CREW = '392daad970a74319a4114381d717d0bb'
DASH = 'https://botetourt.maps.arcgis.com/apps/dashboards/4f1d541ca2e54d4dad313641f252f459'
FIELD = 'https://botetourt.maps.arcgis.com/apps/mapviewer/index.html?webmap=ad07532a2ffd47bd91eb0242cb42f8b4'

# ---------- theme: Fire & EMS ----------
dark = {'secondary': {'main': '#9aa9bd'}, 'primary': {'main': '#fdb833'}, 'info': {'main': '#3d7bff'}, 'success': {'main': '#2f8f4e'},
        'warning': {'main': '#f28c28'}, 'error': {'main': '#c8102e'},
        'surface': {'background': '#0b1320', 'backgroundText': '#ffffff', 'backgroundHint': '#c9d3e2', 'paper': '#111c2e', 'paperText': '#ffffff',
                    'paperHint': '#c9d3e2', 'overlay': '#16233a', 'overlayText': '#ffffff', 'overlayHint': '#c9d3e2'},
        'action': {'selected': {'default': '#fdb833', 'hover': '#ffd27a', 'text': '#1a1200'}, 'default': '#16233a', 'hover': '#22324d', 'text': '#ffffff', 'focus': '#fdb833'}}
opts = {'src': {'primary': {'color': '#fdb833', 'harmonize': True}, 'info': {'color': '#3d7bff', 'harmonize': True}, 'success': {'color': '#2f8f4e', 'harmonize': True},
                'warning': {'color': '#f28c28', 'harmonize': True}, 'error': {'color': '#c8102e', 'harmonize': True}, 'secondary': {'color': '#9aa9bd', 'harmonize': True}},
        'sys': {'color': {'mode': 'dark', 'dark': dark}}}
c['customThemeOptions'] = opts
for t in c.get('savedThemes', []): t['customThemeOptions'] = copy.deepcopy(opts); t['name'] = 'Fire & EMS'
c['header']['backgroundColor'] = '#0b1320'
c['header']['height'] = {'LARGE': 88, 'MEDIUM': 88, 'SMALL': '108px'}

def img(wid, label, file, w, h, link=None, alt='', scale='Fit'):
    u = '${appResourceUrl}/images/app/' + file
    W[wid] = {'uri': 'widgets/common/image/', 'version': '1.22.0', 'label': label, 'id': wid, 'config': {'functionConfig': {
        'altText': alt or label, 'toolTip': '', 'linkParam': link or {}, 'scale': scale,
        'imageParam': {'url': u, 'originalUrl': u, 'fileName': file, 'originalName': file, 'imgSourceType': 'BY_UPLOAD',
                       'fileFormat': 'image/png' if file.endswith('png') else 'image/jpeg', 'originalId': file.split('.')[0], 'originalWidth': w, 'originalHeight': h},
        'imageDisplayQualityMode': 'ORIGINAL', 'imgSourceType': '', 'srcExpression': None, 'imageFillMode': 'FIT' if scale == 'Fit' else 'FILL'}, 'styleConfig': {}}}

def page_link(p): return {'linkType': 'PAGE', 'value': p}
def web_link(u, target='_blank'): return {'linkType': 'WEB_ADDRESS', 'value': u, 'openType': target}
BUILDER = 'https://beacon-web.dmurray-5fa.workers.dev/preplan.html'

def btn(wid, label, text, link, color='#16233a', border='#fdb833', textc='#ffffff'):
    W[wid] = {'uri': 'widgets/common/button/', 'version': '1.22.0', 'label': label, 'id': wid, 'config': {
        'functionConfig': {'text': text, 'textExpression': None, 'linkParam': link, 'toolTip': text, 'toolTipExpression': None},
        'styleConfig': {'useCustom': True, 'themeStyle': {'quickStyleType': 'secondary'}, 'customStyle': {
            'regular': {'background': {'color': color, 'fillType': 'FILL'}, 'text': {'color': textc, 'bold': True, 'size': '17px'},
                        'border': {'type': 'solid', 'color': border, 'width': '2px'}, 'borderRadius': {'number': [12, 12, 12, 12], 'unit': 'px'}},
            'hover': {'background': {'color': '#22324d', 'fillType': 'FILL'}, 'text': {'color': '#ffffff'}}}}}}

def text(wid, label, html, bg='rgba(11,19,32,0.92)'):
    W[wid] = {'uri': 'widgets/common/text/', 'version': '1.21.0', 'label': label, 'id': wid,
              'config': {'text': html, 'style': {'wrap': True, 'verticalAlign': 'center', 'padding': 'p-2'}},
              'style': {'background': {'color': bg, 'fillType': 'FILL'}, 'borderRadius': {'number': [10, 10, 10, 10], 'unit': 'px'},
                        'border': {'type': 'solid', 'color': '#22324d', 'width': '1px'}}}

def box(wid, **bb): return {'type': 'WIDGET', 'widgetId': wid, 'bbox': bb, 'setting': {}}
def layout(lid, items):
    L[lid] = {'type': 'FIXED', 'content': {str(i): it for i, it in enumerate(items)}, 'order': [str(i) for i in range(len(items))]}

# ---------- remove the old page widgets ----------
for k in ['widget_tip', 'widget_how']: W.pop(k, None)
for k in [k for k in L if k.startswith(('layout_b', 'layout_h'))]: L.pop(k)

# ---------- HOME ----------
img('w_hero', 'Hero', 'fe_hero.jpg', 2400, 640, alt='Know the building before the call. Botetourt County Fire and EMS', scale='Fill')
img('w_hero_s', 'Hero (phone)', 'fe_hero.jpg', 2400, 640, alt='Know the building before the call', scale='Fit')
img('w_t_new', 'Tile: New preplan', 'tile_new.png', 900, 460, page_link('page_build'), 'New preplan. Walk a building and build its preplan. No sign-in.')
img('w_t_upd', 'Tile: Update', 'tile_update.png', 900, 460, page_link('page_build'), 'Update a preplan with its preplan ID. No sign-in.')
img('w_t_guide', 'Tile: Field guide', 'tile_guide.png', 900, 460, page_link('page_guide'), 'Field guide: what to capture.')
img('w_t_map', 'Tile: Approved preplans', 'tile_map.png', 900, 460, web_link(FIELD), 'Approved preplans on the Field map. County sign-in.')
btn('w_b_appr', 'Approvers button', 'Approvers: Preplan Review (county sign-in)', page_link('page_review'))
btn('w_b_hyd', 'Hydrants button', 'Hydrants: inspect, flow test, report a problem', page_link('page_hydrants'), color='#C8102E', border='#ffffff')
# iPad landscape
layout('layout_home_l', [
    box('w_hero', left='1.5%', top='14px', width='97%', height='31%'),
    box('w_t_new', left='1.5%', top='34%', width='48%', height='27%'), box('w_t_upd', left='50.5%', top='34%', width='48%', height='27%'),
    box('w_t_guide', left='1.5%', top='62.5%', width='48%', height='27%'), box('w_t_map', left='50.5%', top='62.5%', width='48%', height='27%'),
    box('w_b_hyd', left='1.5%', top='calc(100% - 66px)', width='48%', height='52px'), box('w_b_appr', left='50.5%', top='calc(100% - 66px)', width='48%', height='52px')])
# iPad portrait
layout('layout_home_m', [
    box('w_hero', left='2%', top='12px', width='96%', height='22%'),
    box('w_t_new', left='2%', top='25%', width='47.5%', height='30%'), box('w_t_upd', left='50.5%', top='25%', width='47.5%', height='30%'),
    box('w_t_guide', left='2%', top='57%', width='47.5%', height='30%'), box('w_t_map', left='50.5%', top='57%', width='47.5%', height='30%'),
    box('w_b_hyd', left='2%', top='calc(100% - 72px)', width='47.5%', height='56px'), box('w_b_appr', left='50.5%', top='calc(100% - 72px)', width='47.5%', height='56px')])
# phone
layout('layout_home_s', [
    box('w_hero_s', left='2%', top='6px', width='96%', height='14%'),
    box('w_t_new', left='4%', top='15%', width='92%', height='18%'), box('w_t_upd', left='4%', top='34%', width='92%', height='18%'),
    box('w_t_guide', left='4%', top='53%', width='92%', height='18%'), box('w_t_map', left='4%', top='72%', width='92%', height='18%'),
    box('w_b_hyd', left='4%', top='calc(100% - 58px)', width='45%', height='48px'), box('w_b_appr', left='51%', top='calc(100% - 58px)', width='45%', height='48px')])

# ---------- NEW + UPDATE (map + form) ----------
base_map = W['widget_4']
base_form = W['widget_s123']
base_form['config']['hides'] = ['navbar', 'header', 'description', 'footer', 'theme']
W['widget_4']['label'] = 'Map (new preplan)'
W['widget_s123']['label'] = 'Form (new preplan)'
m2 = copy.deepcopy(base_map); m2['id'] = 'w_map_upd'; m2['label'] = 'Map (update)'; m2['layouts'] = {'MapFixedLayout': {'LARGE': 'layout_m4', 'MEDIUM': 'layout_m5', 'SMALL': 'layout_m6'}}
for x in ['layout_m4', 'layout_m5', 'layout_m6']: L[x] = {'type': 'FIXED', 'content': {}, 'order': []}
W['w_map_upd'] = m2
f2 = copy.deepcopy(base_form); f2['id'] = 'w_form_upd'; f2['label'] = 'Form (update)'; f2['config']['defaultValue'] = {'submit_type': 'Update'}
W['w_form_upd'] = f2
text('w_tip_new', 'Tip (new)', '<p><span style="font-size: 15px; color: rgb(255, 255, 255);"><strong style="color: rgb(253, 184, 51);">1</strong>&nbsp; Tap the parcel to fill the address &nbsp; <strong style="color: rgb(253, 184, 51);">2</strong>&nbsp; Drop the form\'s pin on the front door &nbsp; <strong style="color: rgb(253, 184, 51);">3</strong>&nbsp; Walk it, then Submit. <span style="color: rgb(185, 197, 214);">Yellow = county buildings, red = hydrants.</span></span></p>')
text('w_tip_upd', 'Tip (update)', '<p><span style="font-size: 15px; color: rgb(255, 255, 255);"><strong style="color: rgb(253, 184, 51);">Update:</strong> enter the preplan ID from the printed preplan (PP-0000-xxxx), tap the parcel, then walk it again. <span style="color: rgb(185, 197, 214);">For a small fix, ask an approver to edit the approved preplan instead.</span></span></p>')
def split(lid_l, lid_m, lid_s, mapw, formw, tipw):
    layout(lid_l, [box(mapw, left='0%', top='0%', width='57%', height='100%'), box(tipw, left='14px', top='auto', bottom='34px', width='calc(57% - 28px)', height='58px'),
                   box(formw, left='57%', top='0%', width='43%', height='100%')])
    layout(lid_m, [box(mapw, left='0%', top='0%', width='100%', height='40%'), box(tipw, left='56px', top='calc(40% - 70px)', width='calc(100% - 112px)', height='58px'),
                   box(formw, left='0%', top='40%', width='100%', height='60%')])
    layout(lid_s, [box(mapw, left='0%', top='0%', width='100%', height='34%'), box(tipw, left='50px', top='calc(34% - 86px)', width='calc(100% - 100px)', height='76px'),
                   box(formw, left='0%', top='34%', width='100%', height='66%')])
split('layout_new_l', 'layout_new_m', 'layout_new_s', 'widget_4', 'widget_s123', 'w_tip_new')
split('layout_upd_l', 'layout_upd_m', 'layout_upd_s', 'w_map_upd', 'w_form_upd', 'w_tip_upd')

# ---------- FIELD GUIDE ----------
W['w_guide'] = {'uri': 'widgets/common/embed/', 'version': '1.22.0', 'label': 'Field guide', 'id': 'w_guide',
                'config': {'embedType': 'code', 'embedCode': open('guide.html').read(), 'expression': '', 'enableLabel': False, 'honorThemeFont': False}}
for k in ['layout_guide_l', 'layout_guide_m', 'layout_guide_s']: layout(k, [box('w_guide', left='0%', top='0%', width='100%', height='100%')])

# ---------- BUILD + REVIEW (the BEACON pages, embedded) ----------
REVIEW = 'https://beacon-web.dmurray-5fa.workers.dev/preplan-review.html'
def embed_url(wid, label, url):
    W[wid] = {'uri': 'widgets/common/embed/', 'version': '1.22.0', 'label': label, 'id': wid,
              'config': {'embedType': 'url', 'staticUrl': url, 'expression': '<p>' + url + '</p>', 'embedCode': '', 'enableLabel': False, 'autoRefresh': False}}
embed_url('w_build', 'Preplan Builder', BUILDER)
embed_url('w_review', 'Preplan Review', REVIEW)
for k in ['layout_build_l', 'layout_build_m', 'layout_build_s']: layout(k, [box('w_build', left='0%', top='0%', width='100%', height='100%')])
for k in ['layout_review_l', 'layout_review_m', 'layout_review_s']: layout(k, [box('w_review', left='0%', top='0%', width='100%', height='100%')])
# Hydrants (Dec 2): the Builder's hydrant screen
embed_url('w_hyd', 'Hydrants', BUILDER + '?start=hydrants')
for k in ['layout_hyd_l', 'layout_hyd_m', 'layout_hyd_s']: layout(k, [box('w_hyd', left='0%', top='0%', width='100%', height='100%')])

# ---------- pages ----------
def pg(pid, label, lay, default=False):
    return {'id': pid, 'mode': 'FIT_WINDOW', 'type': 'NORMAL', 'layout': {'LARGE': lay + '_l', 'MEDIUM': lay + '_m', 'SMALL': lay + '_s'},
            'isDefault': default, 'isVisible': True, 'label': label, 'header': True, 'footer': False}
c['pages'] = {'page_home': pg('page_home', 'Home', 'layout_home', True), 'page_build': pg('page_build', 'Build', 'layout_build'), 'page_review': pg('page_review', 'Review', 'layout_review'), 'page_hydrants': pg('page_hydrants', 'Hydrants', 'layout_hyd'), 'page_guide': pg('page_guide', 'Field guide', 'layout_guide')}
c['pageStructure'] = [{'page_home': []}, {'page_build': []}, {'page_review': []}, {'page_hydrants': []}, {'page_guide': []}]
for k in ['widget_4', 'widget_s123', 'w_map_upd', 'w_form_upd', 'w_tip_new', 'w_tip_upd']: W.pop(k, None)
for k in [k for k in L if k.startswith(('layout_new', 'layout_upd', 'layout_m'))]: L.pop(k)
c['dataSources'] = {}
W['widget_1']['config']['functionConfig']['linkParam'] = page_link('page_home')
W['widget_2']['config']['functionConfig']['linkParam'] = page_link('page_home')
# header: menu gets more room on iPad
L['layout_1']['content']['2']['bbox'].update({'left': '40%', 'width': '58%'})
c['attributes']['title'] = 'Fire Preplans - Botetourt County Fire & EMS'
json.dump(c, open('pp_app.json', 'w'))
print('widgets', len(W), 'layouts', len(L), 'bytes', len(json.dumps(c)))
