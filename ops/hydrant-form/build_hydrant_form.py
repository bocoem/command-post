"""Builds the BEACON Hydrant Report Survey123 XLSForm (backup to the hydrant screen in the Preplans app).

Writes to BOCO_Hydrants_Intake (layer Hydrant_Reports, Create only). Field names and choice values
match hy.data.js (window.HY_SCHEMA) and the layer domains exactly.

  python3 ops/hydrant-form/build_hydrant_form.py <out.xlsx>
"""
import sys, openpyxl

OUT = sys.argv[1] if len(sys.argv) > 1 else 'BEACON Hydrant Report.xlsx'
B = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/'
SUBMIT = B + 'BOCO_Hydrants_Intake/FeatureServer'
HYD = B + 'Hydrants/FeatureServer/0'
NEAR = HYD + '?distance=60&units=esriSRUnit_Meter&outFields=Location_ID,Location_Name,Operational_Status,Static_Pressure,Authority'

COLS = ['type', 'name', 'label', 'hint', 'required', 'relevant', 'calculation', 'default', 'appearance',
        'readonly', 'constraint', 'constraint_message', 'parameters', 'body::esri:style',
        'bind::esri:fieldType', 'bind::esri:fieldLength', 'bind::esri:parameters']
NF = 'null'
rows = []
PROBS = [(l.split(' ')[0].lower().strip('/,') + str(i), l) for i, l in enumerate(['Damaged / hit', 'Leaking', 'Hard to open', 'Will not open', 'Will not drain', 'Caps seized / missing',
          'Threads damaged', 'Blocked (brush, snow, fence, parking)', 'Hard to find / no marker', 'Low pressure', 'Needs paint'])]
def q(type, name, label=None, **kw):
    kw = {k.replace('__', '::').replace('_C_', ':'): v for k, v in kw.items()}
    d = {'type': type, 'name': name}
    if label is not None: d['label'] = label
    d.update(kw)
    bad = set(d) - set(COLS)
    if bad: raise KeyError(bad)
    rows.append([d.get(c) for c in COLS])
def calc(name, expr): q('calculate', name, name, calculation=expr, **{'bind::esri:fieldType': NF})

T = '${report_type}'
NOT_NEW = f"{T} != 'New hydrant'"
FLOW = f"{T} = 'Flow test'"
INSP = f"{T} = 'Inspection'"
DRY = "selected(${hyd_kind}, 'Dry hydrant') or selected(${hyd_kind}, 'Draft site') or selected(${hyd_kind}, 'Cistern / tank')"

# ---------------- page 1: which hydrant
q('begin group', 'p_where', 'Which hydrant', appearance='field-list')
q('note', 'intro', '<b>BEACON hydrant report</b><br>Backup to the hydrant screen in the Preplans app. Use this when the app is not handy. '
  'A reviewer checks every report before it changes the hydrant map.')
q('select_one report_type', 'report_type', 'What are you reporting?', required='yes', default='Inspection',
  appearance='horizontal', **{'bind::esri:fieldLength': 20})
q('geopoint', 'location', 'Hydrant location', required='yes',
  hint='Stand at the hydrant and use your location, or drop the pin on it. The form finds the county hydrant there.')
calc('near', f'pulldata("@layer", "getRecordAt", "{NEAR}", ${{location}})')
calc('near_id', 'pulldata("@json", ${near}, "attributes.Location_ID")')
calc('near_name', 'pulldata("@json", ${near}, "attributes.Location_Name")')
calc('near_status', 'pulldata("@json", ${near}, "attributes.Operational_Status")')
calc('near_psi', 'pulldata("@json", ${near}, "attributes.Static_Pressure")')
calc('near_owner', 'pulldata("@json", ${near}, "attributes.Authority")')
q('note', 'near_note', "<b>County hydrant here:</b> ${near_id} ${near_name}<br>${near_status} ${near_owner}", relevant="string-length(${near_id}) > 0")
q('note', 'near_none', 'No county hydrant within 200 ft of the pin. If this hydrant is not on the map, choose <b>New hydrant</b>.',
  relevant=f"string-length(string(${{location}})) > 0 and string-length(${{near_id}}) = 0 and {NOT_NEW}")
q('integer', 'county_id', 'County hydrant ID (Location_ID)', calculation='${near_id}', relevant=NOT_NEW,
  hint='Filled in from the map. Change it only if the pin picked the wrong hydrant.')
q('text', 'county_name', 'County name / number', calculation='${near_name}', relevant=NOT_NEW,
  **{'bind::esri:fieldLength': 80})
q('select_one hyd_kind', 'hyd_kind', 'Kind of water source', required='yes', default='Municipal',
  **{'bind::esri:fieldLength': 20})
q('text', 'water_system', 'Water system / owner', calculation='${near_owner}',
  hint='Western Virginia Water Authority, town, private owner…', **{'bind::esri:fieldLength': 60})
q('text', 'location_desc', 'Where it is', hint='So the next crew can find it: "NE corner of the lot, behind the guardrail".',
  appearance='multiline', **{'bind::esri:fieldLength': 200})
q('end group', 'p_where')

# ---------------- page 2: what you found
q('begin group', 'p_found', 'What you found', appearance='field-list', relevant=f"{T} != 'Correction'")
q('select_one in_service', 'in_service', 'Found it', required=f"{T} != 'Correction'", appearance='horizontal',
  calculation=f"if({T} = 'Problem', 'Out of service', 'In service')", **{'bind::esri:fieldLength': 20})
q('select_multiple problems', 'probs', 'Problems found', appearance='minimal',
  relevant=f"{T} = 'Problem' or ${{in_service}} != 'In service'", required=f"{T} = 'Problem'",
  **{'bind::esri:fieldType': NF})
# select_multiple names can't hold spaces, so store the labels the way hy.js does: "A, B, C"
calc('probs_txt', 'concat(' + ', '.join(f"if(selected(${{probs}}, '{n}'), ', {l}', '')" for n, l in PROBS) + ')')
q('hidden', 'problems', 'problems', calculation="if(string-length(${probs_txt}) > 2, substr(${probs_txt}, 2), '')",
  **{'bind::esri:fieldLength': 300})
for n, lab in [('opened_ok', 'Opened and flowed'), ('drains_ok', 'Drained after closing'),
               ('caps_ok', 'Caps and threads good'), ('clear_ok', '3 ft clear all round')]:
    q('select_one yn', n, lab, appearance='horizontal', relevant=f"{INSP} and not({DRY})", **{'bind::esri:fieldLength': 3})
q('text', 'outlets', 'Outlets', hint='e.g. "2 × 2½ in, 1 × 4½ in steamer"', relevant=f"{NOT_NEW} and not({DRY})",
  **{'bind::esri:fieldLength': 80})
q('end group', 'p_found')

# ---------------- page 3: flow test (NFPA 291)
q('begin group', 'p_flow', 'Flow test', appearance='field-list', relevant=FLOW)
q('note', 'flow_tip', 'Read static on the test hydrant, open the flow hydrant, read pitot at the flowing outlet and residual at the test hydrant. '
  'The form works out the flow, what is available at 20 psi, and the NFPA 291 class.')
q('decimal', 'static_psi', 'Static pressure (psi)', required=FLOW, constraint='. > 0 and . < 300')
q('decimal', 'residual_psi', 'Residual pressure (psi)', required=FLOW, constraint='. >= 0 and . < ${static_psi}',
  constraint_message='Residual must be lower than static.')
q('decimal', 'pitot_psi', 'Pitot pressure (psi)', required=FLOW, constraint='. > 0 and . < 200')
q('decimal', 'outlet_in', 'Flowing outlet size (in)', default='2.5', required=FLOW)
q('decimal', 'outlet_coef', 'Outlet coefficient', default='0.9', required=FLOW,
  hint='0.9 smooth, rounded outlet · 0.8 square, sharp · 0.7 square, projecting into the barrel.')
q('integer', 'flow_gpm', 'Flow during test (gpm)', readonly='yes',
  calculation="if(${pitot_psi} > 0 and ${outlet_in} > 0, round(29.84 * ${outlet_coef} * ${outlet_in} * ${outlet_in} * pow(${pitot_psi}, 0.5), 0), '')")
q('integer', 'avail_20_gpm', 'Available at 20 psi (gpm)', readonly='yes',
  calculation="if(${flow_gpm} > 0 and ${static_psi} > 20 and ${residual_psi} < ${static_psi}, round(${flow_gpm} * pow((${static_psi} - 20) div (${static_psi} - ${residual_psi}), 0.54), 0), '')")
calc('class_gpm', "if(${avail_20_gpm} > 0, ${avail_20_gpm}, ${flow_gpm})")
q('text', 'nfpa_class', 'NFPA 291 class', readonly='yes',
  calculation="if(${class_gpm} > 0, if(${class_gpm} >= 1500, 'AA', if(${class_gpm} >= 1000, 'A', if(${class_gpm} >= 500, 'B', 'C'))), '')",
  **{'bind::esri:fieldLength': 2})
q('select_one cap_color', 'cap_color', 'Bonnet / cap color now', appearance='minimal', **{'bind::esri:fieldLength': 24})
q('note', 'paint_note', '<b>Paint check:</b> class ${nfpa_class} should be ${want_color}. Note it if the bonnet needs repainting.',
  relevant="string-length(${nfpa_class}) > 0 and string-length(${cap_color}) > 0 and ${cap_color} != ${want_color}")
calc('want_color', "if(${nfpa_class} = 'AA', 'Light blue (AA)', if(${nfpa_class} = 'A', 'Green (A)', if(${nfpa_class} = 'B', 'Orange (B)', if(${nfpa_class} = 'C', 'Red (C)', ''))))")
q('text', 'flow_hyd', 'Flowing hydrant (if not this one)', **{'bind::esri:fieldLength': 60})
q('end group', 'p_flow')

# ---------------- page 4: new hydrant / rural supply
q('begin group', 'p_new', 'Hydrant details', appearance='field-list', relevant=f"{T} = 'New hydrant' or {DRY}")
q('select_one yn', 'steamer', 'Steamer (4½ in or larger) outlet', appearance='horizontal',
  relevant=f"not({DRY})", **{'bind::esri:fieldLength': 3})
q('integer', 'capacity_gal', 'Water available (gallons)', relevant=DRY, hint='Tank or cistern size, or a fair guess for a pond.')
q('decimal', 'lift_ft', 'Draft lift (ft)', relevant=DRY, hint='Height from the water surface to the pump intake.')
q('text', 'supply_notes', 'Draft / tank notes', relevant=DRY, appearance='multiline',
  hint='Access, turnaround, freezes in winter, pipe size, who to call.', **{'bind::esri:fieldLength': 300})
q('end group', 'p_new')

# ---------------- page 5: map correction
q('begin group', 'p_fix', 'Map correction', appearance='field-list', relevant=f"{T} = 'Correction'")
q('text', 'fix_what', 'What is wrong on the county map', required=f"{T} = 'Correction'",
  hint='Wrong spot, removed, wrong owner, wrong size…', **{'bind::esri:fieldLength': 120})
q('text', 'fix_detail', 'What it should be', appearance='multiline', **{'bind::esri:fieldLength': 300})
q('end group', 'p_fix')

# ---------------- page 6: wrap up
q('begin group', 'p_end', 'Notes and who checked it', appearance='field-list')
q('text', 'notes', 'Notes', appearance='multiline', **{'bind::esri:fieldLength': 500})
q('image', 'photo', 'Photo', hint='One clear photo of the hydrant and anything wrong with it.', parameters='max-pixels=1280')
q('dateTime', 'found_date', 'Date checked', default='now()', required='yes')
q('text', 'crew_name', 'Checked by', required='yes', **{'bind::esri:fieldLength': 80})
q('text', 'crew_unit', 'Unit / station', hint='e.g. Engine 1, Station 3', **{'bind::esri:fieldLength': 40})
q('end group', 'p_end')

# ---------------- hidden ids (match hy.js: HY-yymm-xxxx; new hydrants key on their report ID)
q('hidden', 'report_id', 'report_id', calculation="once(concat('HY-', format-date(now(), '%y%m'), '-', substr(uuid(), 0, 4)))",
  **{'bind::esri:fieldLength': 20})
q('hidden', 'hyd_key', 'hyd_key',
  calculation=f"if({T} = 'New hydrant' or string-length(string(${{county_id}})) = 0, ${{report_id}}, concat('C', ${{county_id}}))",
  **{'bind::esri:fieldLength': 30})

CH = [
 ('report_type', ['Inspection', 'Flow test', 'Problem', 'New hydrant', 'Correction']),
 ('hyd_kind', ['Municipal', 'Private', 'Dry hydrant', 'Draft site', 'Cistern / tank']),
 ('in_service', ['In service', 'Limited use', 'Out of service']),
 ('yn', ['Yes', 'No']),
 ('cap_color', ['Light blue (AA)', 'Green (A)', 'Orange (B)', 'Red (C)', 'Not painted / other']),
]

wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'survey'
ws.append(COLS); [ws.append(r) for r in rows]
c = wb.create_sheet('choices'); c.append(['list_name', 'name', 'label'])
for ln, vals in CH:
    for v in vals: c.append([ln, v, v])
for n, l in PROBS: c.append(['problems', n, l])
s = wb.create_sheet('settings')
s.append(['form_title', 'form_id', 'version', 'instance_name', 'submission_url', 'style'])
s.append(['BEACON Hydrant Report', 'Hydrant_Reports', '1.0', "concat(${report_type}, ' · ', ${county_name})", SUBMIT, 'pages'])
wb.save(OUT)
print(OUT, len(rows), 'rows')
