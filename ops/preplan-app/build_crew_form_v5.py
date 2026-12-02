import openpyxl, copy, sys
src='/home/claude/pp-form/orig/esriinfo/BEACON Fire Preplan.xlsx'
dst='/home/claude/pp-form/v5/esriinfo/BEACON Fire Preplan.xlsx'
wb=openpyxl.load_workbook(src); ws=wb['survey']
hdr=[c.value for c in ws[1]]; H={h:i for i,h in enumerate(hdr)}
rows=[list(r) for r in ws.iter_rows(min_row=2,values_only=True) if any(v not in (None,'') for v in r)]
def R(**kw):
    r=[None]*len(hdr)
    for k,v in kw.items(): r[H[k.replace('__','::').replace('_C_',':')]]=v
    return r
def mk(type,name,label=None,**kw):
    d={'type':type,'name':name}
    if label is not None: d['label']=label
    d.update(kw); r=[None]*len(hdr)
    for k,v in d.items(): r[H[k]]=v
    return r
NF='null'
FT='bind::esri:fieldType'
B='https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/'
PCL=B+'Parcels/FeatureServer/3'
HYD=B+'Hydrants/FeatureServer/0'
HYDR=HYD+'?distance=152&units=esriSRUnit_Meter&outFields=Location_ID,Location_Name,Operational_Status,Static_Pressure,Authority'
HYDC=HYD+'?distance=152&units=esriSRUnit_Meter&outStatistics=[{"statisticType":"count","onStatisticField":"OBJECTID","outStatisticFieldName":"n"}]'
def idx(name):
    for i,r in enumerate(rows):
        if r[H['name']]==name: return i
    raise KeyError(name)
def setv(name,col,val): rows[idx(name)][H[col]]=val
# --- intro
setv('intro','label','<b>BEACON fire preplan</b><br>Drop the pin on the front door first: the form fills in the county address, building size and nearby hydrants for you. Walk the building, add what you find, and put the key features on the map. An approver checks it before it shows on the Command Board. Nothing here is shown to the public.')
# --- Start page: move geopoint up right after site_id, then lookups
g=rows.pop(idx('site_location'))
g[H['label']]='Front door (side A)'
g[H['hint']]='Put the pin on the main entrance first. The county address, building size and hydrants fill in from here, and the Command Board finds the preplan from this spot.'
rows.insert(idx('site_id')+1,g)
look=[
 mk('calculate','pcl','pcl',calculation=f'pulldata("@layer", "getRecordAt", "{PCL}", ${{site_location}})',**{FT:NF}),
 mk('calculate','pcl_addr','pcl_addr',calculation='pulldata("@json", ${pcl}, "attributes.LocAddr")',**{FT:NF}),
 mk('calculate','pcl_city','pcl_city',calculation='pulldata("@json", ${pcl}, "attributes.LocCity")',**{FT:NF}),
 mk('calculate','pcl_year','pcl_year',calculation='pulldata("@json", ${pcl}, "attributes.yrbuilt")',**{FT:NF}),
 mk('calculate','pcl_sqft','pcl_sqft',calculation='pulldata("@json", ${pcl}, "attributes.SqFT")',**{FT:NF}),
 mk('calculate','pcl_water','pcl_water',calculation='pulldata("@json", ${pcl}, "attributes.Water")',**{FT:NF}),
 mk('calculate','hyd_n','hyd_n',calculation=f'pulldata("@layer", "getValueAt", "attributes.n", \'{HYDC}\', ${{site_location}})',**{FT:NF}),
 mk('calculate','hyd1','hyd1',calculation=f'pulldata("@layer", "getRecordAt", "{HYDR}", ${{site_location}})',**{FT:NF}),
 mk('calculate','hyd1_txt','hyd1_txt',calculation="if(string-length(pulldata(\"@json\", ${hyd1}, \"attributes.Location_ID\")) > 0, concat(pulldata(\"@json\", ${hyd1}, \"attributes.Location_ID\"), if(string-length(pulldata(\"@json\", ${hyd1}, \"attributes.Location_Name\")) > 0, concat(' ', pulldata(\"@json\", ${hyd1}, \"attributes.Location_Name\")), ''), if(string-length(pulldata(\"@json\", ${hyd1}, \"attributes.Operational_Status\")) > 0, concat(', ', pulldata(\"@json\", ${hyd1}, \"attributes.Operational_Status\")), ''), if(string-length(pulldata(\"@json\", ${hyd1}, \"attributes.Static_Pressure\")) > 0, concat(', static ', pulldata(\"@json\", ${hyd1}, \"attributes.Static_Pressure\"), ' psi'), '')), '')",**{FT:NF}),
 mk('note','county_note',"<b>From county records</b><br>${pcl_addr}, ${pcl_city}<br>Built ${pcl_year} · ${pcl_sqft} sq ft on the parcel<br>County hydrants within 500 ft: ${hyd_n}",relevant="string-length(${pcl_addr}) > 0 or ${hyd_n} > 0",**{FT:NF}),
 mk('note','county_none','No county parcel found at the pin. Check the pin is on the building, or type the address below.',relevant="string-length(string(${site_location})) > 0 and string-length(${pcl_addr}) = 0 and string-length(${pcl}) > 0",**{FT:NF}),
]
i=idx('site_location')+1
for k,r in enumerate(look): rows.insert(i+k,r)
setv('address','calculation',"if(string-length(${pcl_addr}) > 0, concat(${pcl_addr}, if(string-length(${pcl_city}) > 0, concat(', ', ${pcl_city}), '')), '')")
setv('address','hint','Filled in from the county parcel at the pin. Change it if CAD would dispatch it differently.')
setv('community','calculation',"${pcl_city}")
# --- Building page
setv('total_sqft','calculation',"if(${pcl_sqft} > 0, ${pcl_sqft}, '')")
setv('total_sqft','hint','Filled in from county records when they have it. Fix it if the building differs.')
tips=[
 ("Educational (school)","Schools: note the student count, relocation site, lockdown/SRP doors, gym and cafeteria (assembly), and the reunification point."),
 ("Day care","Day care: note how many children under 2 and how staff move them (cribs, wagons), and the relocation site."),
 ("Health care (hospital, nursing home)","Health care: defend in place. Note smoke compartments, how many residents can't walk, the oxygen supply, and the charge-nurse station."),
 ("Ambulatory health care","Ambulatory care: note patients who may be sedated or unable to leave, and medical gas or oxygen storage."),
 ("Residential board and care","Board and care: note residents who need help to leave, staff at night, and locked or memory-care units."),
 ("Detention / correctional","Detention: note sally ports, who controls the locks, and where inmates go in an evacuation."),
 ("Assembly","Assembly: note the posted occupant load, main and secondary exits, and any stage, rigging or pyrotechnics."),
 ("Storage / warehouse","Warehouse: note rack storage height, commodity (plastics, aerosols, tires), in-rack sprinklers, and roof-collapse risk."),
 ("Industrial","Industrial: note processes, dust or combustible metals, LOTO points, and who on site can shut down equipment."),
 ("Apartments / multifamily","Apartments: note units per floor, the stair layout, attic or truss voids, and where the unit-numbering starts."),
 ("Hotel / motel / dormitory","Hotel / dorm: note room count, night staffing and the location of the guest roster."),
 ("Agricultural / barn","Barn: note livestock, hay storage, fuel and fertilizer, and the water source (pond, draft site)."),
 ("Vacant / under construction","Vacant / construction: note open shafts, missing stairs, holes in floors, and whether it is secured. Consider a defensive-only marking."),
 ("Critical infrastructure / utility","Utility: note who must be on scene before entry, energized equipment, and the 24/7 control-room number."),
]
i=idx('occupancy')+1
for k,(occ,t) in enumerate(tips):
    rows.insert(i+k, mk('note',f'tip_{k}',t,relevant=f"${{occupancy}} = '{occ}'",**{FT:NF}))
# --- Water page
setv('water_supply','calculation',"if(${hyd_n} > 0, 'Hydrant', '')")
setv('water_supply','hint','Set to Hydrant when the county shows one within 500 ft. Change it if that is wrong.')
setv('water_notes','calculation',"if(${hyd_n} > 0, concat(${hyd_n}, ' county hydrant(s) within 500 ft', if(string-length(${hyd1_txt}) > 0, concat('; e.g. ', ${hyd1_txt}), ''), '. '), '')")
setv('water_notes','hint','Starts with the county hydrants near the pin. Add fill sites, draft sites and tanker needs.')
# --- Map it checklist
i=idx('map_note')
setv('map_note','label','Add one entry per item and place its pin. Each one lands on the Command Board as the matching symbol. The list below shows what is still missing.')
chk=[
 mk('calculate','ft_all','ft_all',calculation="join(' ', ${feature_type})",**{FT:NF}),
 mk('calculate','ft_missing','ft_missing',calculation=(
  "concat("
  "if(contains(${ft_all}, 'side_a'), '', 'Side A · '),"
  "if(contains(${ft_all}, 'side_b'), '', 'Side B · '),"
  "if(contains(${ft_all}, 'side_c'), '', 'Side C · '),"
  "if(contains(${ft_all}, 'side_d'), '', 'Side D · '),"
  "if(contains(${ft_all}, 'fdc') or not(${sprinkler} = 'Full' or ${sprinkler} = 'Partial' or starts-with(${standpipe}, 'Class')), '', 'FDC · '),"
  "if(contains(${ft_all}, 'riser') or not(${sprinkler} = 'Full' or ${sprinkler} = 'Partial'), '', 'Riser · '),"
  "if(contains(${ft_all}, 'facp') or ${alarm} = 'None' or string-length(${alarm}) = 0, '', 'Alarm panel · '),"
  "if(contains(${ft_all}, 'knox') or string-length(${knox_location}) = 0, '', 'Knox box · '),"
  "if(contains(${ft_all}, 'ue'), '', 'Electric shutoff · '),"
  "if(contains(${ft_all}, 'ug') or contains(${ft_all}, 'uw'), '', 'Gas / water shutoff · '),"
  "if(contains(${ft_all}, 'solar') or not(${solar_pv} = 'Yes'), '', 'Solar disconnect · '),"
  "if(contains(${ft_all}, 'ess') or not(${ess_battery} = 'Yes'), '', 'Battery storage · '),"
  "if(contains(${ft_all}, 'water') or contains(${ft_all}, 'dump'), '', 'Water source'))"),**{FT:NF}),
 mk('note','ft_todo',"<b>Still to map:</b> ${ft_missing}",relevant="string-length(${ft_missing}) > 0",**{FT:NF}),
 mk('note','ft_done',"<b>Everything on the checklist is mapped.</b>",relevant="string-length(${ft_missing}) = 0",**{FT:NF}),
]
for k,r in enumerate(chk): rows.insert(i+1+k,r)
# --- Photos checklist (after add_photos)
i=idx('add_photos')
pchk=[
 mk('calculate','ph_all','ph_all',calculation="join('|', ${photo_view})",**{FT:NF}),
 mk('calculate','ph_missing','ph_missing',calculation=(
  "concat("
  "if(contains(${ph_all}, 'Side A'), '', 'Side A · '),"
  "if(contains(${ph_all}, 'Side B'), '', 'Side B · '),"
  "if(contains(${ph_all}, 'Side C'), '', 'Side C · '),"
  "if(contains(${ph_all}, 'Side D'), '', 'Side D · '),"
  "if(contains(${ph_all}, 'FDC') or not(${sprinkler} = 'Full' or ${sprinkler} = 'Partial' or starts-with(${standpipe}, 'Class')), '', 'FDC · '),"
  "if(contains(${ph_all}, 'Sprinkler riser') or not(${sprinkler} = 'Full' or ${sprinkler} = 'Partial'), '', 'Riser · '),"
  "if(contains(${ph_all}, 'Fire alarm panel') or ${alarm} = 'None' or string-length(${alarm}) = 0, '', 'Alarm panel · '),"
  "if(contains(${ph_all}, 'Utilities'), '', 'Utilities'))"),**{FT:NF}),
 mk('note','ph_todo',"<b>Photos still worth taking:</b> ${ph_missing}",relevant="${add_photos} = 'Yes' and string-length(${ph_missing}) > 0",**{FT:NF}),
]
for k,r in enumerate(pchk): rows.insert(i+1+k,r)
# --- Finish summary
i=idx('done_note')
rows.insert(i, mk('note','summary',"<b>Check before you send</b><br>${site_name}<br>${address}<br>Map items: ${ft_count} · Photos: ${ph_count} · Hazmat rows: ${hz_count}<br>Not mapped yet: ${ft_missing}",**{FT:NF}))
rows.insert(i, mk('calculate','hz_count','hz_count',calculation="count(${material})",**{FT:NF}))
rows.insert(i, mk('calculate','ph_count','ph_count',calculation="count(${photo_view})",**{FT:NF}))
rows.insert(i, mk('calculate','ft_count','ft_count',calculation="count(${feature_type})",**{FT:NF}))
# write back
ws.delete_rows(2, ws.max_row)
for r in rows: ws.append(r)
st=wb['settings']; sh=[c.value for c in st[1]]; st.cell(2, sh.index('version')+1, '5.0')
wb.save(dst); print('rows',len(rows))
