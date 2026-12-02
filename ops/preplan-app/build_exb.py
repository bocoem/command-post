import json, copy
sw=json.load(open('/tmp/sw.json'))
B='https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/'
WM='ccdd14fa866e4b7883f714b817407c55'
CREW='392daad970a74319a4114381d717d0bb'
c={k:copy.deepcopy(sw[k]) for k in ['exbVersion','mainSizeMode','theme','customTheme','customThemeOptions','savedThemes','savedThemeSelectedId','sharedThemeVariables','forBuilderAttributes','template','mainLocale','footer','header','widgetsManifest'] if k in sw}
c['attributes']={'portalUrl':'https://botetourt.maps.arcgis.com','title':'Fire Preplans - Botetourt County Fire & EMS'}
c['dialogs']={};c['messageConfigs']={};c['views']={};c['sections']={};c['historyLabels']={}
W={}
for k in ['widget_1','widget_3','widget_24','widget_25']: W[k]=copy.deepcopy(sw['widgets'][k])
fc1=W['widget_1']['config']['functionConfig']; fc1['linkParam']={'linkType':'PAGE','value':'page_build'}; fc1['altText']='Botetourt County Fire & EMS patch'
fc1['imageParam']={'url':'${appResourceUrl}/images/header/fe_patch.png','originalUrl':'${appResourceUrl}/images/header/fe_patch.png','fileName':'fe_patch.png','originalName':'fe_patch.png','imgSourceType':'BY_UPLOAD','fileFormat':'image/png','originalId':'fe_patch','originalWidth':480,'originalHeight':540}
w2=copy.deepcopy(sw['widgets']['widget_2']); fc=w2['config']['functionConfig']
fc['altText']='Fire Preplans. Botetourt County Fire and EMS'; fc['linkParam']={'linkType':'PAGE','value':'page_build'}
fc['imageParam']={'url':'${appResourceUrl}/images/header/fe_lockup.png','originalUrl':'${appResourceUrl}/images/header/fe_lockup.png','fileName':'fe_lockup.png','originalName':'fe_lockup.png','imgSourceType':'BY_UPLOAD','fileFormat':'image/png','originalId':'fe_lockup','originalWidth':627,'originalHeight':150}
W['widget_2']=w2
for k,f in [('widget_24','fe_banner_desktop.jpg'),('widget_25','fe_banner_phone.jpg')]:
    p=W[k]['config']['functionConfig']['imageParam']; u='${appResourceUrl}/images/header/'+f
    p.update({'url':u,'originalUrl':u,'fileName':f,'originalName':f,'originalId':f.split('.')[0]})
# header layouts: copy, fix lockup size ratio 627x150
L={}
for lk in ['layout_1','layout_2']: L[lk]=copy.deepcopy(sw['layouts'][lk])
L['layout_1']['content']['0']['bbox'].update({'left':'16px','top':'8px','width':'64px','height':'72px'})
L['layout_1']['content']['1']['bbox'].update({'left':'92px','width':'251px','height':'60px'})
L['layout_2']['content']['0']['bbox'].update({'left':'8px','top':'5px','width':'45px','height':'50px'})
L['layout_2']['content']['1']['bbox'].update({'width':'176px','height':'42px'})
# data source
c['dataSources']={'dataSource_1':{'id':'dataSource_1','type':'WEB_MAP','sourceLabel':'BEACON Preplans - Crew Builder Map','itemId':WM,'portalUrl':'https://botetourt.maps.arcgis.com','childDataSourceJsons':{
 'pcl':{'id':'dataSource_1-pcl','type':'FEATURE_LAYER','sourceLabel':'Parcels (county)','portalUrl':'https://botetourt.maps.arcgis.com','itemId':'c5f003d7cc0e4e209aa649ed2b11ce66','layerId':'3','url':B+'Parcels/FeatureServer/3'},
 'bldg':{'id':'dataSource_1-bldg','type':'FEATURE_LAYER','sourceLabel':'Buildings (county outlines)','portalUrl':'https://botetourt.maps.arcgis.com','itemId':'01cd00aef610486f90a96b8db49417e9','layerId':'1','url':B+'LandRecords/FeatureServer/1'},
 'hyd':{'id':'dataSource_1-hyd','type':'FEATURE_LAYER','sourceLabel':'Hydrants (county)','portalUrl':'https://botetourt.maps.arcgis.com','itemId':'c4b67dc3be544469a6229267dd8ef254','layerId':'0','url':B+'Hydrants/FeatureServer/0'}}}}
# map
m=copy.deepcopy(sw['widgets']['widget_4']); m['id']='widget_4'; m['label']='Crew map'
m['config']['initialMapDataSourceID']='dataSource_1'
m['config']['toolConfig'].update({'canSearch':True,'canLocate':True,'canLayers':True,'canLegend':False,'canBaseMap':False})
m['config']['initialMapState']={'viewPoint':{'rotation':0,'scale':144447.6,'targetGeometry':{'spatialReference':{'latestWkid':3857,'wkid':102100},'x':-8890200,'y':4507600}},'extent':{'spatialReference':{'latestWkid':3857,'wkid':102100},'xmin':-8905300,'ymin':4495600,'xmax':-8875100,'ymax':4519600},'rotation':0,'viewType':'2d'}
m['config']['popupDockPosition']='bottom-left'
m['layouts']={'MapFixedLayout':{'LARGE':'layout_m1','MEDIUM':'layout_m2','SMALL':'layout_m3'}}
for x in ['layout_m1','layout_m2','layout_m3']: L[x]={'type':'FIXED','content':{},'order':[]}
W['widget_4']=m
# survey123 widget
W['widget_s123']={'uri':'widgets/survey123/','version':'1.22.0','label':'Fire preplan form','id':'widget_s123',
 'config':{'surveyItemId':CREW,'portalUrl':'https://botetourt.maps.arcgis.com','embeds':['fullScreen','onSubmitted'],'hides':['navbar','header','description','footer','theme'],'mode':'new','activeLinkData':True,
  'fieldQuestionMapping':[{'field':'LocAddr','question':'address'},{'field':'LocCity','question':'community'}],'selectionChangeBehavior':'','dsType':'FEATURE_LAYER',
  'layerViewInfo':{'dataSourceId':'dataSource_1-pcl','mainDataSourceId':'dataSource_1-pcl','rootDataSourceId':'dataSource_1'},'selectedSurveyQuestionFields':[]},
 'useDataSources':[{'dataSourceId':'dataSource_1-pcl','mainDataSourceId':'dataSource_1-pcl','rootDataSourceId':'dataSource_1'}]}
# tip on the map
W['widget_tip']={'uri':'widgets/common/text/','version':'1.21.0','label':'Map tip','id':'widget_tip','config':{'text':'<p><span style="font-size: 14px; color: rgb(255, 255, 255);"><strong>1.</strong> Tap the building\'s parcel to fill in the address. <strong>2.</strong> In the form, drop the pin on the front door. Yellow outlines are county buildings; red dots are hydrants.</span></p>','style':{'wrap':True,'verticalAlign':'center','padding':'p-2'}},
 'style':{'background':{'color':'rgba(14,32,51,0.88)','fillType':'FILL'},'borderRadius':{'number':[8,8,8,8],'unit':'px'}}}
def lay(map_box,form_box,tip_box):
    return {'type':'FIXED','content':{'0':{'type':'WIDGET','widgetId':'widget_4','bbox':map_box,'setting':{}},'1':{'type':'WIDGET','widgetId':'widget_s123','bbox':form_box,'setting':{}},'2':{'type':'WIDGET','widgetId':'widget_tip','bbox':tip_box,'setting':{}}},'order':['0','2','1']}
L['layout_b1']=lay({'left':'0%','top':'0%','width':'56%','height':'100%'},{'left':'56%','top':'0%','width':'44%','height':'100%'},{'left':'12px','top':'auto','bottom':'16px','width':'calc(56% - 24px)','height':'64px'})
L['layout_b2']=lay({'left':'0%','top':'0%','width':'100%','height':'42%'},{'left':'0%','top':'42%','width':'100%','height':'58%'},{'left':'60px','top':'calc(42% - 64px)','width':'calc(100% - 120px)','height':'54px'})
L['layout_b3']=lay({'left':'0%','top':'0%','width':'100%','height':'36%'},{'left':'0%','top':'36%','width':'100%','height':'64%'},{'left':'52px','top':'calc(36% - 84px)','width':'calc(100% - 104px)','height':'72px'})
for k in ['layout_b2','layout_b3']:
    L[k]['content']['2']['setting']={}
# how-it-works page (embed code)
card='background:#0E2033;border:1px solid #1C3A5C;border-radius:10px;padding:18px;'
eye='font-size:12px;font-weight:800;letter-spacing:.08em;color:#FDB833;text-transform:uppercase'
def step(n,t,d): return f'<div style="display:flex;gap:12px;padding:10px 0;border-top:1px solid #15304A"><span style="flex:none;width:28px;height:28px;border-radius:50%;background:#FDB833;color:#0E2033;font-weight:800;font-size:14px;text-align:center;line-height:28px">{n}</span><div><div style="font-weight:700">{t}</div><div style="font-size:14px;color:#A9B8C8">{d}</div></div></div>'
def btn(href,t): return f'<a href="{href}" target="_blank" style="display:block;background:#15304A;border:2px solid #FDB833;color:#fff;font-weight:700;text-decoration:none;border-radius:8px;padding:12px 14px">{t}</a>'
html=('<div style="margin:-8px;padding:14px 14px 40px;min-height:100vh;background:#0A1724;color:#F2F4F7;font-family:\'Avenir Next\',Avenir,\'Segoe UI\',Roboto,Arial,sans-serif;font-size:15px;line-height:1.5"><div style="max-width:760px;margin:0 auto;display:flex;flex-direction:column;gap:12px">'
 f'<div style="{card}border-left:5px solid #FDB833"><div style="{eye}">Botetourt County Fire &amp; EMS · Emergency Management</div><div style="font-size:30px;font-weight:800;line-height:1.1;margin:6px 0 10px">Fire Preplans</div><div style="font-size:16px;color:#C9D3DE">Crews walk a building and send a preplan from here, no sign-in needed. An approver checks it, and only approved preplans reach the Field map and the Command Board.</div><div style="height:4px;margin-top:16px;border-radius:2px;background:linear-gradient(90deg,#D02129 0 33%,#FDB833 33% 66%,#2E3192 66%)"></div></div>'
 f'<div style="{card}"><div style="{eye}">For crews</div><div style="font-size:20px;font-weight:800;margin:2px 0 8px">Build a preplan</div>'
 + step(1,'Find the building','On <b>Build a preplan</b>, zoom to the building. Yellow outlines are county buildings, red dots are hydrants. Tap the parcel to fill in the address.')
 + step(2,'Drop the pin on the front door','In the form, place the pin on side A. The form fills in the county address, building size and hydrants within 500 ft.')
 + step(3,'Walk it and map it','Add the sides, FDC, riser, panel, Knox box and shutoffs on the <b>Map it</b> page. The form lists what is still missing.')
 + step(4,'Send it','Write down the preplan ID on the last page. An update needs it. Nothing shows in the field until it is approved.')
 + '</div>'
 f'<div style="{card}"><div style="{eye}">No signal on site?</div><div style="font-size:15px;color:#C9D3DE">Use the <b>ArcGIS Survey123</b> field app instead: open the crew form link once while connected, and the app keeps the form and your preplan until you are back in range. <a style="color:#FDB833" href="https://survey123.arcgis.com/share/{CREW}?open=native">Open in the Survey123 app</a></div></div>'
 f'<div style="{card}"><div style="{eye}">For approvers and officers (county sign-in)</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:10px">'
 + btn('https://botetourt.maps.arcgis.com/apps/dashboards/4f1d541ca2e54d4dad313641f252f459','Review queue (dashboard)')
 + btn('https://survey123.arcgis.com/share/f0568d791f9241ed805bb126fc41107a','Review form')
 + btn('https://botetourt.maps.arcgis.com/apps/mapviewer/index.html?webmap=ad07532a2ffd47bd91eb0242cb42f8b4','Field map (approved)')
 + btn('https://botetourt.maps.arcgis.com/apps/mapviewer/index.html?webmap=a9967586d57141c39049af828979eee6','Protected map')
 + btn('https://beacon-web.dmurray-5fa.workers.dev/commandboard.html','Command Board')
 + '</div></div>'
 f'<div style="{card}"><div style="{eye}">Keep it clean</div><div style="font-size:15px;color:#C9D3DE">Knox box spots, gate codes and contacts never reach the open Field map; they stay on the Protected side for chiefs and ICs. Schools, health care, day care and other restricted occupancies stay Protected-only.</div></div>'
 '<div style="text-align:center;font-size:12px;color:#8FA0B4;padding:6px 0">Address, building and hydrant data come from Botetourt County GIS and are for reference only.<br/>© Botetourt County Emergency Management · Fire &amp; EMS</div></div></div>')
W['widget_how']={'uri':'widgets/common/embed/','version':'1.22.0','label':'How it works','id':'widget_how','config':{'embedType':'code','embedCode':html,'expression':'','enableLabel':False,'honorThemeFont':False}}
for k in ['layout_h1','layout_h2','layout_h3']: L[k]={'type':'FIXED','content':{'0':{'type':'WIDGET','widgetId':'widget_how','bbox':{'left':'0%','top':'0%','width':'100%','height':'100%'},'setting':{}}},'order':['0']}
c['pages']={'page_build':{'id':'page_build','mode':'FIT_WINDOW','type':'NORMAL','layout':{'LARGE':'layout_b1','MEDIUM':'layout_b2','SMALL':'layout_b3'},'isDefault':True,'isVisible':True,'label':'Build a preplan','header':True,'footer':False},
 'page_how':{'id':'page_how','mode':'FIT_WINDOW','type':'NORMAL','layout':{'LARGE':'layout_h1','MEDIUM':'layout_h2','SMALL':'layout_h3'},'isDefault':False,'isVisible':True,'label':'How it works','header':True,'footer':False}}
c['pageStructure']=[{'page_build':[]},{'page_how':[]}]
c['layouts']=L; c['widgets']=W
json.dump(c,open('pp_app.json','w'))
print(len(json.dumps(c)))
