/* BEACON tool catalog — the ONE list behind the Responder Operations Directory (bocoem.org/responder).
   Every BEACON tool people open lives here once: what it is, which mission area it belongs to, who can open it,
   which role sections list it, and the ArcGIS item(s) behind it (so the access can be checked against ArcGIS).

   KEEP THIS CURRENT (master doc rule 13): any time a BEACON tool is added, renamed, retired, moved, or its sharing
   changes, edit this file in the same push, then run EM Ops → Setup → Hub pages (or have Claude run it). That step
   rebuilds the role sections, the All tools catalog, the role tile counts and the access table from this list, and
   checks every item's real ArcGIS sharing against what this file says (a mismatch is reported, never hidden).
   `node ops/test-catalog.mjs` checks the list itself (keys, links, roles that can't open what they're shown).

   Fields:
     k     key (unique)            g   mission area (GROUPS key)         n   name          ty  kind (Web app, Dashboard…)
     acc   open   = no sign-in (ArcGIS item public)        group  = ArcGIS sign-in + an access group
           county = any county ArcGIS account (org)        own    = the outside service's own login
           code   = BEACON setup code (no ArcGIS login)    pilot  = native app on TestFlight (invite from EM)
     who   groups that can open it (ROLES / extra keys below); 'all' = anyone
     pub   open tools meant for the public (listed under Everyone). Open but responder-only tools leave it off.
     in    role sections that list it (em, so, fire, disp, da, shel, lead, all)
     d     one or two sentences       b  buttons [[label, url], …] (first is the main one)
     tag   small note (offline, Survey123 app…)       only  red pill (e.g. "Preplan reviewers only")
     ask   group to ask for if it won't open           items ArcGIS item ids checked by the audit
     note  extra sentence on the role row only

   EM Operations shows this same list from the inside (ops/watch-app.js: one page per area, each tool framed in EM Operations).
   Setup → Hub pages refreshes it together with the directory, so a tool added here appears in both. */
(function (root) {
  'use strict';
  var BASE = 'https://beacon-web.dmurray-5fa.workers.dev/';
  var AGO = 'https://botetourt.maps.arcgis.com';
  var S123 = 'https://survey123.arcgis.com/share/';
  var EXB = 'https://experience.arcgis.com/experience/';
  var HUB = 'https://bocoem-botetourt.hub.arcgis.com';
  var RES = AGO + '/sharing/rest/content/items/4a92157ef20543ffb1904ffa7591c227/resources/';
  function dash(id) { return AGO + '/apps/dashboards/' + id; }
  function mapv(id) { return AGO + '/apps/mapviewer/index.html?webmap=' + id; }
  function inst(kind, id) { return AGO + '/apps/instant/' + kind + '/index.html?appid=' + id; }

  // access groups (ArcGIS group titles) and the short names used on chips
  var GROUPS = {
    em: { t: 'BOCO Access 1 - Emergency Management (Full Access)', s: 'Emergency Mgmt', d: 'EM staff. Everything.' },
    so: { t: "BOCO Access 2 - Sheriff's Office", s: "Sheriff's Office", d: 'Deputies and SO staff. SO and Fire CAD, Overwatch, shared tools.' },
    fire: { t: 'BOCO Access 3 - Fire & EMS', s: 'Fire & EMS', d: 'Fire & EMS. Fire CAD, Fire map, shared tools. No law enforcement or shelter items.' },
    disp: { t: 'BOCO Access 4 - Emergency Communications (Dispatch)', s: 'Dispatch', d: 'Telecommunicators. All CAD, Overwatch, shared tools.' },
    daf: { t: 'BOCO Role - Damage Assessment Field Teams', s: 'DA Field', d: 'Add-on for assessors from any agency.' },
    dac: { t: 'BOCO Role - Damage Assessment Coordinators', s: 'DA Coordinator', d: 'Add-on for DA leads.' },
    shel: { t: 'BOCO Role - Shelter Staff', s: 'Shelter Staff', d: 'Add-on for shelter managers, DSS, Red Cross. Personal information.' },
    hcr: { t: 'BOCO Role - House Check Reviewers', s: 'House Check Reviewer', d: 'Add-on for supervisors reviewing house checks. Personal information.' },
    bof: { t: 'BOCO Role - Building Officials', s: 'Building Official', d: 'Add-on for the Building Official and inspectors: the Building Official page of Storm Follow-ups (assign, complete, notes). Needs an ArcGIS user type that can edit.' },
    ems: { t: 'BOCO Role - EMS Patient Care (Protected)', s: 'EMS patient care', d: 'Add-on for EMS supervisors and MCI leads: patient records in the MCI tools. Personal health information.' },
    pre: { t: 'BOCO Role - Preplans (Review)', s: 'Preplan approvers', d: 'Add-on for preplan approvers: the review form, the Preplan Program dashboard and the review map. Needs a Survey123-capable account.' },
    prot: { t: 'BOCO Role - Preplans (Protected)', s: 'Preplan readers', d: 'Add-on for chiefs and ICs: full approved preplans (Knox, contacts, photos).' },
    lead: { t: 'BOCO Role - Leadership & Partners (Read-Only)', s: 'Leadership', d: 'Add-on for county leadership, VDEM, partners. Read-only.' }
  };

  // role sections, in page order (tile text and colour)
  var ROLES = [
    { r: 'em', h: 'Emergency Management', sub: 'EOC staff', c: '#FDB833', grp: ['em'], hint: 'You can open every tool on this page. These are the ones the EOC uses most; the rest are under All tools.' },
    { r: 'so', h: "Sheriff's Office", sub: 'Deputies and staff', c: '#C9A227', grp: ['so'] },
    { r: 'fire', h: 'Fire & EMS', sub: 'Career and volunteer', c: '#E23A41', grp: ['fire'], hint: 'Preplan approvers and MCI patient care need an add-on group too (see Get access).' },
    { r: 'disp', h: 'Dispatch', sub: 'Emergency Communications', c: '#4FA3FF', grp: ['disp'], hint: 'Storm calls go in the Dispatch Storm Report form. Overwatch shows them on the map.' },
    { r: 'da', h: 'Damage Assessment', sub: 'Field teams and coordinators', c: '#36D399', grp: ['daf', 'dac'], hint: 'Field teams get the first three. Coordinators get all of them.' },
    { r: 'shel', h: 'Shelter Staff', sub: 'Managers, DSS, Red Cross', c: '#A78BFA', grp: ['shel'] },
    { r: 'lead', h: 'Leadership & Partners', sub: 'County leaders, VDEM', c: '#94A3B8', grp: ['lead'] },
    { r: 'all', h: 'Everyone', sub: 'No sign-in needed', c: '#FFFFFF', grp: [], hint: 'Open to anyone, no sign-in. Responder-only forms and apps (Stormwatch Responder, responder storm and house check forms, preplan forms) are listed under each agency instead: don\'t post those links publicly.' }
  ];
  // which access groups belong to which role section (a role section may only list what its people can open)
  var ROLE_GROUPS = { em: ['em'], so: ['so'], fire: ['fire', 'ems', 'pre', 'prot'], disp: ['disp'], da: ['daf', 'dac'], shel: ['shel'], lead: ['lead'], all: [] };

  // mission areas for the All tools catalog, in page order
  var AREAS = [
    ['cmd', 'Incident Command & Field'],
    ['eoc', 'EOC Command & Coordination'],
    ['sa', 'Situational Awareness & Maps'],
    ['cad', 'CAD Agency Dashboards'],
    ['pp', 'Fire Preplans'],
    ['storm', 'Stormwatch & House Checks'],
    ['da', 'Damage Assessment'],
    ['care', 'Mass Care, Sheltering & Reunification'],
    ['log', 'Logistics, Resources & Volunteers'],
    ['pio', 'Public Information & Outreach'],
    ['apps', 'BEACON Phone & iPad Apps (pilot)'],
    ['spec', 'Special Operations: Swiftwater, SAR & UAS']
  ];

  var R4 = ['em', 'so', 'fire', 'disp'];
  var OFF = 'Works offline · save to home screen', HOME = 'Save to home screen', S1 = 'Survey123 app or browser';
  var RESP = 'For responders only: don\'t post the link publicly.';

  var TOOLS = [
    // ---------- Incident Command & Field ----------
    { k: 'cp', g: 'cmd', n: 'Command Post', ty: 'Web app', acc: 'group', who: R4, in: R4, tag: OFF, b: [['Open Command Post', BASE]], d: 'Run an incident: ICS 201–215 forms, resources, assignments, activity log and briefings. Shared live through ArcGIS; works offline and catches up when the connection is back.' },
    { k: 'cb', g: 'cmd', n: 'Command Board', ty: 'Tablet / computer', acc: 'group', who: R4, in: ['em', 'so', 'fire', 'disp'], tag: OFF, b: [['Open Command Board', BASE + 'commandboard.html']], d: 'Tap-first command board for fire alarms, structure fires and the first hour of any incident: units, divisions and groups, benchmarks, PAR timer, MAYDAY and CAN reports. Approved preplans load onto the map. Truck iPads use the Command Board app instead (setup code, no ArcGIS login).' },
    { k: 'ops', g: 'cmd', n: 'EM Ops tools', ty: 'Web app', acc: 'group', who: R4, in: R4, tag: OFF, b: [['Open EM Ops', BASE + 'ops.html']], d: 'County resources and requests, PODs, infrastructure, flood watch, volunteers, cost recovery and training, all tied to the Command Post incident. You see the tools your group can use.' },
    { k: 'ci', g: 'cmd', n: 'Check-In', ty: 'Phone app', acc: 'group', who: R4, in: R4, tag: OFF, b: [['Open Check-In', BASE + 'checkin.html']], d: 'Check in and out of an incident from your phone, or scan a unit tag or volunteer badge. Lands on the Command Post resources list and ICS 211.' },
    { k: 'sci', g: 'cmd', n: 'Responder Check-In form', ty: 'Survey123 form', acc: 'open', pub: 1, who: ['all'], in: ['so', 'fire', 'disp', 'shel', 'all'], tag: S1, items: ['8e8b061ab7424a14b9d99d9ab77e64f4'], b: [['Open form', S123 + '8e8b061ab7424a14b9d99d9ab77e64f4']], d: 'Check in to an incident (ICS 211) from any phone with no sign-in, including mutual aid. To check out, fill it in again with status Checked Out.' },
    { k: 'par', g: 'cmd', n: 'Check-In & PAR', ty: 'Dashboard', acc: 'group', who: R4, in: ['em', 'fire'], items: ['f7ffe1ce7270409b8fdd98dc603fa3ad', '026e17b899ac45349220d39362981ca0'], b: [['Open', dash('f7ffe1ce7270409b8fdd98dc603fa3ad')], ['Staff map', mapv('026e17b899ac45349220d39362981ca0')]], d: 'Who is checked in (ICS 211) and PAR roll calls, from the check-in forms and apps.' },
    { k: 'mci', g: 'cmd', n: 'MCI', ty: 'Phone app', acc: 'group', who: ['em', 'ems'], in: ['em', 'fire'], tag: OFF, ask: GROUPS.ems.t, b: [['Open MCI', BASE + 'mci.html']], d: 'Mass casualty triage (scan the tag), transport and the hospital board. Patient records are visible only to EM and the EMS patient care group.' },
    { k: 'ovw', g: 'cmd', n: 'Countywide Operations Overview', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], only: 'Emergency Management only', items: ['2523a96edfbb4c2cb23960b627b2a751', 'b7aca471ede944179e648958835cc187'], b: [['Open', dash('2523a96edfbb4c2cb23960b627b2a751')], ['Operations map', mapv('b7aca471ede944179e648958835cc187')]], d: 'One screen for the EOC wall: six headline numbers, the county operations map, what needs attention and the latest activity across every module.' },

    // ---------- EOC Command & Coordination ----------
    { k: 'emw', g: 'eoc', n: 'EM Operations', ty: 'Web app', acc: 'group', who: ['em'], in: ['em'], tag: HOME, items: ['0ed836c463984dcc86ab3e1a6d36831a'], b: [['Open EM Operations', EXB + '0ed836c463984dcc86ab3e1a6d36831a']], d: 'The way in to all of BEACON for Emergency Management. Opens on the field guide; the BEACON bar under the header (Situation, Incident, EOC, Storm, Damage, Mass care, Logistics, Public info, Preplans, All of BEACON) opens every area, and each tool opens inside EM Operations. Also SitReps, checklists and Update my lifeline.' },
    { k: 'sitd', g: 'eoc', n: 'EOC Situation Report', ty: 'Dashboard', acc: 'group', who: ['em', 'lead'], in: ['em', 'lead'], items: ['7fed4d180873410ba0a65c655f380605'], b: [['Open', dash('7fed4d180873410ba0a65c655f380605')]], d: 'Live SitRep board: lifeline impacts, running updates, shelter counts and damage totals.' },
    { k: 'sit', g: 'eoc', n: 'EOC Situation Report form', ty: 'Survey123 form', acc: 'group', who: ['em'], in: ['em'], tag: S1, items: ['631f7ff13dea429cbf8f04de16405a44'], b: [['Open form', S123 + '631f7ff13dea429cbf8f04de16405a44']], d: 'Write the EOC situation report (SitRep) in the VDEM format.' },
    { k: 'lls', g: 'eoc', n: 'EOC Lifeline Status', ty: 'Dashboard', acc: 'group', who: ['em', 'so', 'fire', 'disp', 'lead'], in: ['so', 'fire', 'disp', 'lead'], tag: HOME, items: ['86f6e800804d4ec09b0cd568607f7664'], b: [['Open', dash('86f6e800804d4ec09b0cd568607f7664')]], d: 'The eight community lifelines and their current status, sized for a phone.' },
    { k: 'llr', g: 'eoc', n: 'Lifeline Report', ty: 'Survey123 form', acc: 'open', who: ['lead', 'em'], in: ['lead'], tag: S1, items: ['3ceac2d67f0b40059c94fcbfb4e08b67'], b: [['Open form', S123 + '3ceac2d67f0b40059c94fcbfb4e08b67']], d: 'Lifeline leads report the status of their lifeline (Stabilized, Impacted or Destabilized) and what changed. No sign-in. It updates the county lifeline status and alerts Emergency Management in Teams.' },
    { k: 'llrd', g: 'eoc', n: 'EOC Lifeline Reports', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['227f9502d77c49e0a16c70d174f6ca29'], b: [['Open', dash('227f9502d77c49e0a16c70d174f6ca29')]], d: 'Incoming lifeline reports from lifeline leads, for Emergency Management to review and set the official lifeline status.' },
    { k: 'lle', g: 'eoc', n: 'Community Lifelines Editor', ty: 'Survey123 form', acc: 'group', who: ['em'], in: ['em'], tag: S1, items: ['7c9164a17c294dd3982b62c12d150128'], b: [['Open form', S123 + '7c9164a17c294dd3982b62c12d150128']], d: 'Set each lifeline\'s status and description. Feeds EM Operations and every lifeline dashboard.' },
    { k: 'fr', g: 'eoc', n: 'EOC Field Reports', ty: 'Dashboard', acc: 'group', who: ['em', 'so', 'fire', 'disp', 'lead'], in: ['so', 'fire', 'disp', 'lead'], items: ['80c1786c92dc492b80a75a3f02c72944'], b: [['Open', dash('80c1786c92dc492b80a75a3f02c72944')]], d: 'Every storm and field report from responders, dispatch and the public, with photos and a map.' },
    { k: 'lead', g: 'eoc', n: 'EM Leadership Dashboard', ty: 'Dashboard', acc: 'group', who: ['lead'], in: ['lead'], items: ['929c8e9c97bd4c16accad6d3409595fd'], b: [['Open', dash('929c8e9c97bd4c16accad6d3409595fd')]], d: 'Read-only picture for leaders and partners: people on scene, open requests, facilities down, PODs, flood watch and hotline topics. Practice incidents are left out.' },
    { k: 'plan', g: 'eoc', n: 'Plan Library', ty: 'Dashboard', acc: 'group', who: R4, in: R4, items: ['36a97bfd48514560a4b932a52c0a941a', '6f700c40034343a78b01132a3f195bee'], b: [['Open', dash('36a97bfd48514560a4b932a52c0a941a')]], d: 'The EOP, annexes, SOPs and checklists, with review dates.' },
    { k: 'trn', g: 'eoc', n: 'Training & Exercises', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['2df7ecf7a1004b39af1b75294a735584', '0d39837e863b420f83e386c140749ffc'], b: [['Open', dash('2df7ecf7a1004b39af1b75294a735584')]], d: 'NIMS training records, HSEEP exercises and the improvement plan.' },
    { k: 'cost', g: 'eoc', n: 'Cost Recovery', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['89449dc032a7469eb31e678ecc35079b', 'f8b6f16426ab4ef38b517f664040ef99'], b: [['Open', dash('89449dc032a7469eb31e678ecc35079b')]], d: 'FEMA Public Assistance cost ledger: labor, equipment and materials by incident.' },
    { k: 'fg', g: 'eoc', n: 'EM Field Guide', ty: 'Web app', acc: 'open', pub: 1, who: ['all'], in: ['all', 'lead'], tag: HOME, items: ['c7e098280d1c497c9b387ea3fe85a90e'], b: [['Open Field Guide', EXB + 'c7e098280d1c497c9b387ea3fe85a90e']], d: 'Lifeline guidance and quick reference for county departments and partners, with Update my lifeline. No sign-in. Also an iPhone app that works with no signal.' },
    { k: 'contacts', g: 'eoc', n: 'Contacts', ty: 'Web app', acc: 'open', pub: 1, who: ['all'], in: ['all', 'em', 'so', 'fire', 'disp', 'lead'], tag: HOME, items: ['0d543ff02b22408a919915a03517a162', 'c68bbd7652ed40ea9b090ad5d8806fe8'], b: [['Open Contacts', EXB + '0d543ff02b22408a919915a03517a162']], d: 'Phone numbers for the EOC, dispatch, county departments, partners, state agencies, hotlines and the utilities\' damage lines (from Virginia 811), one tap to call. No sign-in. Also on the Field Guide app\'s Contacts screen. Kept in the BOCO_Contacts table.' },
    { k: 'users', g: 'eoc', n: 'BEACON Users (app sign-in)', ty: 'Web page', acc: 'code', who: ['em'], in: ['em'], only: 'Admins, user managers and chiefs', b: [['Open Users page', 'https://beacon-gate.dmurray-5fa.workers.dev/users']], d: 'Add people and truck iPads to the BEACON Command Board and MCI Board apps, issue setup codes (with QR), turn people off and read the change log. Needs your own BEACON setup code; no ArcGIS login.' },

    // ---------- Situational Awareness & Maps ----------
    { k: 'ow', g: 'sa', n: 'Overwatch', ty: 'Web app', acc: 'group', who: ['em', 'so', 'disp'], in: ['em', 'so', 'disp'], tag: HOME, items: ['299778f2f57a472eb478ac1bf21bb424'], b: [['Open Overwatch', EXB + '299778f2f57a472eb478ac1bf21bb424']], d: 'The countywide CAD screen: every call (Sheriff\'s Office included), VDOT, outages, weather and flood maps on one tactical display, with storm reports from the public, responders and dispatch.' },
    { k: 'emim', g: 'sa', n: 'EM Internal Map', ty: 'Map', acc: 'group', who: ['em', 'so', 'disp', 'lead'], in: ['em', 'so', 'disp'], items: ['2b46d8c792444b139b40c4ab97f48c60', 'e54a8b90191947ad938ba6ece3d7a696'], b: [['Open map', inst('media', '2b46d8c792444b139b40c4ab97f48c60')]], d: 'All operational layers: CAD calls, VDOT, outages, warnings, gauges, storm reports and DA.' },
    { k: 'fem', g: 'sa', n: 'Fire & EMS Map', ty: 'Map', acc: 'group', who: ['em', 'fire', 'so', 'disp'], in: ['fire'], items: ['c52f211def554d27aff2348a9bf6da52'], b: [['Open map', mapv('c52f211def554d27aff2348a9bf6da52')]], d: 'Operational map with Fire and EMS calls and units only, plus VDOT, weather and hydrology layers.' },
    { k: 'ct', g: 'sa', n: 'CalTopo Live Tracking', ty: 'Map', acc: 'group', who: R4, in: ['so', 'fire', 'disp'], items: ['9e13c2e804e6497ca6caecfc790bb7dd'], b: [['Open map', mapv('9e13c2e804e6497ca6caecfc790bb7dd')]], d: 'Live unit positions from CalTopo team tracking, updating every few seconds.' },
    { k: 'util', g: 'sa', n: 'Utility Infrastructure Map', ty: 'Map', acc: 'group', who: R4, in: ['em', 'fire'], items: ['f412563f0a2d4702950999d1f6480fed'], b: [['Open map', mapv('f412563f0a2d4702950999d1f6480fed')]], d: 'Power lines, substations, gas pipelines, towers and water facilities by sector, with the county\'s water, sewer, hydrant and fiber layers. For reference only, not for locating: call 811.' },
    { k: 'utilpub', g: 'sa', n: 'Utility Map (public)', ty: 'Public map', acc: 'open', pub: 1, who: ['all'], in: ['all', 'em', 'fire'], items: ['0248ed573b8e4ff2b342215223a8529c', '501aecb19e3346728c0a58385f757e7c'], b: [['Open map', mapv('0248ed573b8e4ff2b342215223a8529c')]], d: 'Power lines, substations, pipelines, communications towers and water facilities from public sources (OpenStreetMap, federal data), plus the county GIS water/sewer mains, hydrants, electric service areas, towers and fiber that are already public. No sign-in. Linked from the Field Guide\'s Energy, Communications and Water Systems pages. Reference only, not for locating: call 811.' },
    { k: 'cinf', g: 'sa', n: 'Critical Infrastructure', ty: 'Dashboard', acc: 'group', who: R4, in: ['em'], items: ['5c60c136ec7443edaaa39695d7ffbec1', '9de8488e071444a4b400c3dd77238bc2'], b: [['Open', dash('5c60c136ec7443edaaa39695d7ffbec1')], ['Staff map', mapv('9de8488e071444a4b400c3dd77238bc2')]], d: 'Facility status reports, power and generator fuel at critical facilities.' },
    { k: 'flood', g: 'sa', n: 'Flood Watch', ty: 'Dashboard', acc: 'group', who: R4, in: ['em', 'so', 'fire'], items: ['4fdd8472ddb447938bdc30f3c6b9a494', '362861a31c794c969c8fd942a562a69b'], b: [['Open', dash('4fdd8472ddb447938bdc30f3c6b9a494')], ['Staff map', mapv('362861a31c794c969c8fd942a562a69b')]], d: 'Low-water crossings and the flood impact thresholds that close them.' },
    { k: 'signal', g: 'sa', n: 'SIGNAL lifeline status', ty: 'Public dashboard', acc: 'open', pub: 1, who: ['all'], in: ['all', 'lead'], items: ['4d677e0a925043988069feb407c834fb'], b: [['Open SIGNAL', dash('4d677e0a925043988069feb407c834fb')]], d: 'The public lifeline readout: the eight community lifelines (Stabilized, Impacted or Destabilized), past conditions and power outages.' },
    { k: 'erm', g: 'sa', n: 'Emergency Response Map', ty: 'Map', acc: 'open', pub: 1, who: ['all'], in: ['all'], items: ['33a37a04995d434b8af1561dc9ddb25a'], b: [['Open map', inst('media', '33a37a04995d434b8af1561dc9ddb25a')]], d: 'Public incident map with the county\'s emergency layers.' },
    { k: 'mt', g: 'sa', n: 'Mapping Tools', ty: 'Web app', acc: 'open', pub: 1, who: ['all'], in: ['all', 'fire'], tag: HOME, items: ['36d30d3482fa4536820ac6de09ddc247'], b: [['Open', EXB + '36d30d3482fa4536820ac6de09ddc247'], ['Offline coordinates', BASE + 'usng.html']], d: 'Coordinate conversion (USNG, MGRS, UTM, lat/long), my location and elevation profiles for land navigation and SAR. The offline page works with no signal.' },

    // ---------- CAD ----------
    { k: 'fecad', g: 'cad', n: 'Fire & EMS CAD', ty: 'Dashboards', acc: 'group', who: ['em', 'fire', 'so', 'disp'], in: ['em', 'fire', 'so', 'disp'], tag: HOME, items: ['b3f3d4c485a447a38fff95ab0e0846e9', '77ffa821ee694da1beb75c3160008955', 'f75b820db1f5469fb607df8e48b186a9'], b: [['Active calls', dash('b3f3d4c485a447a38fff95ab0e0846e9')], ['30 days', dash('77ffa821ee694da1beb75c3160008955')], ['12 months', dash('f75b820db1f5469fb607df8e48b186a9')]], d: 'Fire and EMS active calls and units, plus 30-day and 12-month history with heatmaps. Law enforcement calls are filtered out.' },
    { k: 'socad', g: 'cad', n: 'Sheriff\'s Office CAD', ty: 'Dashboards', acc: 'group', who: ['em', 'so', 'disp'], in: ['em', 'so', 'disp'], tag: HOME, items: ['6de371a431b843d6a9d304ed276f190e', 'e668c716a22a4f259a9d621fc09b693d', '34786c70650948f191bf1a1e35190ac7'], b: [['Active calls', dash('6de371a431b843d6a9d304ed276f190e')], ['30 days', dash('e668c716a22a4f259a9d621fc09b693d')], ['12 months', dash('34786c70650948f191bf1a1e35190ac7')]], d: 'Active law enforcement calls and units, plus 30-day and 12-month history with heatmaps.' },

    // ---------- Fire Preplans ----------
    { k: 'ppa', g: 'pp', n: 'Fire Preplans app', ty: 'Web app', acc: 'open', who: ['fire', 'em'], in: ['fire'], tag: HOME, note: RESP, items: ['4c30bafd19354e7a99a58dc330dd39ea'], b: [['Open', EXB + '4c30bafd19354e7a99a58dc330dd39ea']], d: 'The Fire & EMS home for preplans: Build (the Preplan Builder), Hydrants (inspect, flow test, report a problem, add a missing hydrant), Review (Preplan Review, county sign-in), the field guide (sides A to D, what to map, NFPA 704, photos) and the field map. Building needs no sign-in.' },
    { k: 'ppb', g: 'pp', n: 'Preplan Builder', ty: 'Web app (iPad)', acc: 'open', who: ['fire', 'em'], in: ['fire'], tag: OFF, note: RESP, b: [['New preplan', BASE + 'preplan.html?start=new'], ['Update a preplan', BASE + 'preplan.html?start=update']], d: 'Walk the building on an iPad: drop the front-door pin and the county address, building size, outline and nearby hydrants fill in; tap a symbol then the spot to map sides, FDC, riser, Knox, shutoffs and hazards. Saves drafts on the iPad and sends to the approver. No sign-in.' },
    { k: 'ppf', g: 'pp', n: 'Fire Preplan form', ty: 'Survey123 form', acc: 'open', who: ['fire', 'em'], in: ['fire'], tag: S1, note: RESP, items: ['392daad970a74319a4114381d717d0bb'], b: [['Open form', S123 + '392daad970a74319a4114381d717d0bb']], d: 'The crew form on its own: building facts, fire protection, water, hazards, map features, photos and contacts. Works in the Survey123 field app with no connection. Nothing shows on any map until an approver approves it.' },
    { k: 'hydf', g: 'pp', n: 'Hydrant report form', ty: 'Survey123 form', acc: 'open', who: ['fire', 'em'], in: ['fire'], tag: S1, note: RESP, items: ['091b82276463408fb00e72b34d9f2b57'], b: [['Open form', S123 + '091b82276463408fb00e72b34d9f2b57']], d: 'Backup to the Hydrants screen: inspection, flow test, problem, missing hydrant or map correction. Drop the pin and the county hydrant fills in; a flow test works out gpm at 20 psi and the NFPA 291 class. Works in the Survey123 field app with no connection. No sign-in; the preplan approvers approve it in Preplan Review → Hydrants.' },
    { k: 'hydmap', g: 'pp', n: 'Hydrant field map', ty: 'Map', acc: 'open', who: ['fire', 'em'], in: ['fire'], note: RESP, items: ['50703e868f8a4e43b314094e22cbac22', 'fffbee77afae4be0b8278061b1e2a1c8'], b: [['Open map', mapv('50703e868f8a4e43b314094e22cbac22')], ['Report a hydrant', BASE + 'preplan.html?start=hydrants']], d: 'County hydrants with what Fire & EMS crews have checked: out of service (unconfirmed reports show at once), limited use, flow test class, dry hydrants and draft sites crews added. Crews report from the Hydrants screen of the Preplan Builder / Preplans app (no sign-in); the preplan approvers approve in Preplan Review → Hydrants.' },
    { k: 'pprv', g: 'pp', n: 'Preplan Review', ty: 'Web app', acc: 'group', who: ['pre', 'prot'], in: ['fire'], only: 'Preplan groups only', ask: GROUPS.pre.t, b: [['Open', BASE + 'preplan-review.html']], d: 'Approvers: the queue, each preplan in full (map, every field, hazmat, contacts, photos, what changed in an update), a review checklist, then Approve or Send back. Chiefs and ICs: the approved library. Everyone: print or save any preplan as a PDF with its map (full or field copy). County ArcGIS sign-in. Also the Review page in the Fire Preplans app.' },
    { k: 'ppr', g: 'pp', n: 'Fire Preplan review form', ty: 'Survey123 form', acc: 'group', who: ['pre'], in: ['fire'], only: 'Preplan approvers only', ask: GROUPS.pre.t, tag: S1, items: ['f0568d791f9241ed805bb126fc41107a'], b: [['Open form', S123 + 'f0568d791f9241ed805bb126fc41107a']], d: 'For approvers: approve, send back or retire a submitted preplan. Approval is the only switch that puts it on the field maps and the Command Board. Easiest from the Preplan Program dashboard.' },
    { k: 'ppd', g: 'pp', n: 'Preplan Program', ty: 'Dashboard', acc: 'group', who: ['pre'], in: ['fire'], only: 'Preplan approvers only', ask: GROUPS.pre.t, items: ['4f1d541ca2e54d4dad313641f252f459', 'f5f68d71bf424b72a7effe1e48eb2f64'], b: [['Open', dash('4f1d541ca2e54d4dad313641f252f459')], ['Review map', mapv('f5f68d71bf424b72a7effe1e48eb2f64')]], d: 'The review queue with flags (possible duplicate, update, no location), what needs attention, coverage, and a link to review each preplan in Survey123.' },
    { k: 'ppm', g: 'pp', n: 'Approved preplan maps', ty: 'Maps', acc: 'group', who: ['pre', 'prot'], in: ['fire'], only: 'Preplan groups only', ask: GROUPS.prot.t, items: ['ad07532a2ffd47bd91eb0242cb42f8b4', 'a9967586d57141c39049af828979eee6'], b: [['Field map', mapv('ad07532a2ffd47bd91eb0242cb42f8b4')], ['Protected map', mapv('a9967586d57141c39049af828979eee6')]], d: 'Approved preplans only. Field: no Knox, codes, contacts, photos or restricted buildings. Protected: the full preplan for chiefs and ICs.' },

    // ---------- Stormwatch & House Checks ----------
    { k: 'sw', g: 'storm', n: 'Stormwatch', ty: 'Public app', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: HOME, items: ['c8f438b974da4e2b9d9fd01893687ec4', '565be72ebd21458b83e678e9dbec50e2'], b: [['Open Stormwatch', EXB + 'c8f438b974da4e2b9d9fd01893687ec4'], ['Info page', HUB + '/pages/boco-stormwatch'], ['Flyer', RES + 'marketing/BOCO_Stormwatch_Flyer_Letter.png'], ['Social graphic', RES + 'marketing/BOCO_Stormwatch_Social_1080.png']], d: 'Residents see reported storm problems and send new ones with a photo. The public report form is built in.' },
    { k: 'pss', g: 'storm', n: 'Public Storm Situation Update', ty: 'Survey123 form', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: S1, items: ['8249fcd3b5db4db3a982ab6f4e65acb2'], b: [['Open form', S123 + '8249fcd3b5db4db3a982ab6f4e65acb2']], d: 'For residents to report storm damage themselves (the same form Stormwatch uses). Share it with the public during a storm.' },
    { k: 'swr', g: 'storm', n: 'Stormwatch Responder', ty: 'Web app', acc: 'open', who: R4, in: ['so', 'fire', 'disp'], tag: HOME, note: RESP, items: ['0f7a1564b1db45c2adcb469b56973330'], b: [['Open', EXB + '0f7a1564b1db45c2adcb469b56973330']], d: 'See every storm report and file field reports. The responder storm report and house check forms are built in. Also an iPhone app (see BEACON apps).' },
    { k: 'srs', g: 'storm', n: 'Responder Storm Situation Report', ty: 'Survey123 form', acc: 'open', who: R4, in: ['so', 'fire', 'disp'], tag: S1, note: RESP, items: ['87946e73db344d4da8e41655a205e6e7'], b: [['Open form', S123 + '87946e73db344d4da8e41655a205e6e7']], d: 'Report flooding, road and storm conditions from the field. Reports go to Emergency Management, VDOT and the National Weather Service as needed, and onto the storm maps. For Structural or Property damage, ask for a Building Official follow-up to have the building looked at; EM tracks it in Storm Follow-ups.' },
    { k: 'hcf', g: 'storm', n: 'Responder House Checks form', ty: 'Survey123 form', acc: 'open', who: R4, in: ['so', 'fire'], tag: S1, note: RESP, items: ['3c05a771c9124f6096c7de50b40201b5'], b: [['Open form', S123 + '3c05a771c9124f6096c7de50b40201b5']], d: 'Check on residents after a storm. Say if it is a recheck and whether the address needs another check. Results go to the House Checks staff dashboard and Storm Follow-ups, never to a public map.' },
    { k: 'fu', g: 'storm', n: 'Storm Follow-ups', ty: 'Web app', acc: 'group', who: ['em', 'hcr', 'bof'], in: ['em'], only: 'EM, house check reviewers and Building Officials', items: ['387d9cf0f55b4f23b2e1fbb0d086cb7d'], b: [['Open', EXB + '387d9cf0f55b4f23b2e1fbb0d086cb7d']], d: 'Track what responders flagged after a storm. Building Official: requests from the responder storm report form, Assigned → Completed. House checks: every check with status (Needs recheck, Rechecked, Handled, Referred, Closed), who is on it, when to recheck, and other checks at the same address. A note and the change log are kept on each one. County ArcGIS sign-in. Building Officials (BOCO Role - Building Officials) get the Building Official page; house checks need EM or the House Check Reviewers group.' },
    { k: 'dsr', g: 'storm', n: 'Dispatch Storm Report', ty: 'Survey123 form', acc: 'open', who: ['disp', 'em'], in: ['disp'], tag: S1, note: RESP, items: ['25c0b913f91447e88a85ccf562bdfcbb'], b: [['Open form', S123 + '25c0b913f91447e88a85ccf562bdfcbb']], d: 'Log storm calls (trees down, roads closed, wires down) straight onto the Stormwatch map.' },
    { k: 'hcd', g: 'storm', n: 'House Checks (staff)', ty: 'Dashboard', acc: 'group', who: ['em', 'hcr'], in: ['em'], items: ['ef9a579655aa4e839df5a1688e340185', 'e220f9f0652844ceaf2f46d9d0ef44b0'], b: [['Open', dash('ef9a579655aa4e839df5a1688e340185')]], d: 'Review house check results and follow-ups. Contains personal information.' },

    // ---------- Damage Assessment ----------
    { k: 'dafc', g: 'da', n: 'DA Field Collection', ty: 'Field Maps', acc: 'group', who: ['em', 'daf', 'dac', 'lead'], in: ['da'], tag: 'Needs ArcGIS Field Maps', items: ['4027d85fb4654658ac569f5418cbfd5e'], b: [['Open in Field Maps', 'https://fieldmaps.arcgis.app/?referenceContext=open&itemID=4027d85fb4654658ac569f5418cbfd5e']], d: 'Drop a point on a structure: address, parcel and values fill in, and damage scores to FEMA levels. Assigned zones appear as a to-do list.' },
    { k: 'daws', g: 'da', n: 'DA Windshield Survey', ty: 'QuickCapture', acc: 'group', who: ['em', 'daf', 'dac'], in: ['da'], tag: 'Needs ArcGIS QuickCapture', items: ['2e3ea2ae8f004c95aca68c8844906749'], b: [['Open in QuickCapture', 'https://quickcapture.arcgis.app/?itemId=2e3ea2ae8f004c95aca68c8844906749']], d: 'Big-button damage capture from a vehicle. Each tap records a point.' },
    { k: 'dasf', g: 'da', n: 'DA Survey Forms', ty: 'Survey123 forms', acc: 'group', who: ['em', 'daf', 'dac'], in: ['da'], tag: S1, items: ['6f946bf6e8c54635acd3058f4565743b', '9b7d424f0af14567b52bd586de2f2420', '799199cc50f243538e9622eb5e13453c'], b: [['IA survey', S123 + '6f946bf6e8c54635acd3058f4565743b'], ['PA survey', S123 + '9b7d424f0af14567b52bd586de2f2420'], ['PA inventory', S123 + '799199cc50f243538e9622eb5e13453c']], d: 'Stand-alone Individual Assistance, Public Assistance and PA inventory forms.' },
    { k: 'dacmd', g: 'da', n: 'DA Command', ty: 'Dashboard', acc: 'group', who: ['em', 'dac', 'lead'], in: ['da', 'em', 'lead'], items: ['27c215c4c62b45698ca7a9c1e11bde86'], b: [['Open', dash('27c215c4c62b45698ca7a9c1e11bde86')]], d: 'FEMA IA summary by damage level and PA cost against the county and state thresholds.' },
    { k: 'ida', g: 'da', n: 'VDEM 72-Hour IDA Report', ty: 'Dashboard', acc: 'group', who: ['em', 'dac', 'lead'], in: ['da', 'lead'], items: ['0a099702212a479ea445f2c8d8370468'], b: [['Open', dash('0a099702212a479ea445f2c8d8370468')]], d: 'Printable IA/PA roll-up for VDEM, with Crisis Track CSV export.' },
    { k: 'dazt', g: 'da', n: 'DA Zone Tasking', ty: 'Map app', acc: 'group', who: ['em', 'dac', 'lead'], in: ['da'], items: ['a3a1e3ca87024f37beb721b7fe451363'], b: [['Open', inst('manager', 'a3a1e3ca87024f37beb721b7fe451363')]], d: 'Draw assessment zones and assign them to teams.' },
    { k: 'daops', g: 'da', n: 'DA Operations', ty: 'Web app', acc: 'group', who: ['em', 'dac'], in: ['da'], items: ['4191928dcb0448ed85a379a69a1ef304'], b: [['Open', EXB + '4191928dcb0448ed85a379a69a1ef304']], d: 'Manage and monitor assessments across teams and incidents.' },
    { k: 'iapa', g: 'da', n: 'IA & PA Dashboards', ty: 'Dashboards', acc: 'group', who: ['em', 'dac'], in: ['da'], items: ['e071d37a4fea47c9b28ca0d6350f1b17', 'b02bfe0fed584e2e9d7bffd279d7e6db', '5edbc6f6d8614f879541618c9ee0b13e'], b: [['Both', EXB + 'e071d37a4fea47c9b28ca0d6350f1b17'], ['IA', dash('b02bfe0fed584e2e9d7bffd279d7e6db')], ['PA', dash('5edbc6f6d8614f879541618c9ee0b13e')]], d: 'Individual and Public Assistance dashboards.' },
    { k: 'daph', g: 'da', n: 'DA Photo Viewer', ty: 'Map app', acc: 'group', who: ['em', 'dac'], in: ['da'], items: ['b1a867ffd5a74b0f9801f9900c149a1b'], b: [['Open', inst('attachmentviewer', 'b1a867ffd5a74b0f9801f9900c149a1b')]], d: 'Browse damage photos one record at a time.' },

    // ---------- Mass Care, Sheltering & Reunification ----------
    { k: 'ssa', g: 'care', n: 'Shelter Staff App', ty: 'Phone app', acc: 'group', who: ['em', 'shel'], in: ['shel'], tag: 'Start here · save to home screen', items: ['c07ee1032dc2455e88a5d8984093700a'], b: [['Open app', EXB + 'c07ee1032dc2455e88a5d8984093700a']], d: 'Everything a shelter worker needs on one phone: live roster with one-tap check-out, check-in, staff sign in / out, kiosk links and a quick reference guide.' },
    { k: 'sop', g: 'care', n: 'Shelter Operations', ty: 'Dashboard', acc: 'group', who: ['em', 'shel'], in: ['shel', 'em'], items: ['7dddb021e06f4a52922526bd380a78a7'], b: [['Open', dash('7dddb021e06f4a52922526bd380a78a7')]], d: 'Roster with needs, pets and households, and flags for mismatched check-outs.' },
    { k: 'ssl', g: 'care', n: 'Shelter Staff Log', ty: 'Dashboard', acc: 'group', who: ['em', 'shel'], in: ['shel'], items: ['335fdf12d8bf40b2a7af67d6700fff7d'], b: [['Open', dash('335fdf12d8bf40b2a7af67d6700fff7d')]], d: 'Who is signed in at each shelter, and staff history.' },
    { k: 'shr', g: 'care', n: 'Shelter Roster (phone)', ty: 'Dashboard', acc: 'group', who: ['em', 'shel'], in: ['shel', 'em'], items: ['e04734859e854a65aed748a04c524803'], b: [['Open', dash('e04734859e854a65aed748a04c524803')]], d: 'Phone-first roster of everyone checked in at county shelters, with one-tap prefilled check-out.' },
    { k: 'shf', g: 'care', n: 'Shelter kiosk forms', ty: 'Survey123 forms', acc: 'open', who: ['shel', 'em'], in: ['shel'], tag: 'Kiosk / tablet ready', items: ['09f6597a0cb441d097419b7236b4fde7', '0aee42c90f9342a384a8d330c68f2313', '4b87c3859603436abd7038908784a6b0'], b: [['Evacuee check-in', S123 + '09f6597a0cb441d097419b7236b4fde7'], ['Evacuee check-out', S123 + '0aee42c90f9342a384a8d330c68f2313'], ['Staff sign in / out', S123 + '4b87c3859603436abd7038908784a6b0']], d: 'The forms behind the shelter kiosk and QR signs: evacuees check in and out, staff and volunteers sign in and out. No sign-in.' },
    { k: 'ess', g: 'care', n: 'Emergency Shelter Status', ty: 'Public dashboard', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: 'Kiosk / tablet ready', items: ['567cf2105db548d89b3050634cbeabb1', 'b48a6ef0c47f4dc29adcbbc6f0b8a124'], b: [['Shelter status', dash('567cf2105db548d89b3050634cbeabb1')], ['Shelters page (check-in/out)', HUB + '/pages/shelters'], ['QR signs + kiosk setup (PDF)', RES + 'marketing/BOCO_Shelter_Signs_and_Kiosk_Setup.pdf'], ['Flyer', RES + 'marketing/BOCO_Shelters_Flyer_Letter.png'], ['Social graphic', RES + 'marketing/BOCO_Shelters_Social_1080.png']], d: 'Open shelters, beds available and a map. Check-in and check-out are on the Shelters page.' },
    { k: 'swl', g: 'care', n: 'Safe & Well List', ty: 'Public dashboard', acc: 'open', pub: 1, who: ['all'], in: ['all'], items: ['31e6cb11ba2d458a8e0cd82d7adb3b1a'], b: [['Recovery page', HUB + '/pages/recovery#safe-and-well'], ['List only', dash('31e6cb11ba2d458a8e0cd82d7adb3b1a')]], d: 'Names of people in county shelters who chose to be listed, kept for 7 days after they check out. No phone numbers, addresses or household details.' },
    { k: 'ru', g: 'care', n: 'Reunification', ty: 'Web app', acc: 'group', who: ['em'], in: ['em'], tag: OFF, b: [['Open Reunification', BASE + 'reunify.html']], d: 'Family reunification cases, the family check-in queue, unaccompanied children and the two-person child release.' },
    { k: 'frd', g: 'care', n: 'Family Reunification dashboard', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['c1a86f88c893404bb0c950a9bd99e18f', 'c090ad9c38964d8ba8dd2b31fe06970d'], b: [['Open', dash('c1a86f88c893404bb0c950a9bd99e18f')]], d: 'Reunification cases sorted by last name, family check-ins and the child release log. Personal information.' },
    { k: 'sfam', g: 'care', n: 'Family Check-In form', ty: 'Survey123 form', acc: 'open', pub: 1, who: ['all'], in: ['all', 'shel'], tag: S1, items: ['beb3f36b58c14c24a2c80813b341055e'], b: [['Open form', S123 + 'beb3f36b58c14c24a2c80813b341055e']], d: 'For families: looking for someone, checking in safe, or picking up a child. No sign-in; works on any phone from a QR code. Goes to the Family Reunification staff queue.' },
    { k: 'fam', g: 'care', n: 'Family Reunification Check-In', ty: 'Kiosk / QR', acc: 'open', pub: 1, who: ['all'], in: ['all'], b: [['Open check-in', BASE + 'family.html']], d: 'For families at a reunification site: a tablet kiosk or QR code. Families can add their details but nobody can read records through it. Only post it when a reunification site is open.' },
    { k: 'afn', g: 'care', n: 'Access & Functional Needs', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['011d1bdd884c4b69af29fb5353d70f41', '7a34176907524393b83da1131cdd7d81'], b: [['Open', dash('011d1bdd884c4b69af29fb5353d70f41')]], d: 'AFN registry and welfare checks. Personal information.' },

    // ---------- Logistics, Resources & Volunteers ----------
    { k: 'rr', g: 'log', n: 'Resources & Requests', ty: 'Dashboard', acc: 'group', who: R4, in: ['em'], items: ['8aafdbf658234d6e9f22e4e08716f936', '004fb0d02ca54a8db02d49aa4c335748'], b: [['Open', dash('8aafdbf658234d6e9f22e4e08716f936')], ['Staff map', mapv('004fb0d02ca54a8db02d49aa4c335748')]], d: 'County resource inventory and ICS 213RR requests.' },
    { k: 'pod', g: 'log', n: 'Commodity PODs', ty: 'Dashboard', acc: 'group', who: R4, in: ['em'], items: ['57c5f51eb6ec4b578afe13dd546c61b9', '2afbd3963e234abc8ea8663a2ec5ad96'], b: [['Open', dash('57c5f51eb6ec4b578afe13dd546c61b9')], ['Staff map', mapv('2afbd3963e234abc8ea8663a2ec5ad96')]], d: 'Points of distribution: commodities received and handed out, households served.' },
    { k: 'spod', g: 'log', n: 'POD Distribution Tally', ty: 'Survey123 form', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: S1, items: ['d040ce1cee7b4678865a68daeb17b79c'], b: [['Open form', S123 + 'd040ce1cee7b4678865a68daeb17b79c']], d: 'For POD workers: log commodities received and handed out and households served. No sign-in.' },
    { k: 'svol', g: 'log', n: 'Volunteer Sign-Up', ty: 'Survey123 form', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: S1, items: ['1eb82dd5f6014779aaf328effeef5e4a'], b: [['Open form', S123 + '1eb82dd5f6014779aaf328effeef5e4a']], d: 'Anyone can sign up to volunteer with Emergency Management. No sign-in. Staff follow up and run background checks.' },
    { k: 'vol', g: 'log', n: 'Volunteers', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['e22e77de5c4c43cca461553cd5da91e4', '57e85077db6d4de18a5b969d132ec009'], b: [['Open', dash('e22e77de5c4c43cca461553cd5da91e4')]], d: 'Volunteer and CERT roster and hours, from the sign-up form and check-in.' },

    // ---------- Public Information & Outreach ----------
    { k: 'rb', g: 'pio', n: 'Ready Botetourt (public site)', ty: 'Website', acc: 'open', pub: 1, who: ['all'], in: ['all'], tag: HOME, items: ['4a92157ef20543ffb1904ffa7591c227'], b: [['Open site', HUB], ['Family plan (PDF)', RES + 'Ready_Botetourt_Family_Plan.pdf'], ['Kit checklist (PDF)', RES + 'Ready_Botetourt_Kit_Checklist.pdf'], ['Flyer', RES + 'marketing/Ready_Botetourt_Flyer_Letter.png'], ['Social graphic', RES + 'marketing/Ready_Botetourt_Social_1080.png']], d: 'The public EM site (bocoem.org): plans, hazards, alerts, StormReady, shelters and recovery.' },
    { k: 'faq', g: 'pio', n: 'Questions people are asking', ty: 'Public page', acc: 'open', pub: 1, who: ['all'], in: ['all'], b: [['Open', BASE + 'faq.html']], d: 'PIO-approved answers to the questions coming in to the public information hotline, in English and Spanish.' },
    { k: 'hot', g: 'pio', n: 'Hotline desk', ty: 'Web app', acc: 'group', who: ['em', 'so', 'disp'], in: ['em', 'so', 'disp'], tag: OFF, b: [['Open Hotline', BASE + 'hotline.html']], d: 'Public information line for desktop and tablet: log calls, answer from PIO-approved talking points and live shelter, POD and road facts, and route callers to reunification, AFN, volunteers or the PIO.' },
    { k: 'hlog', g: 'pio', n: 'Hotline Log', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['d6a8a116de5d464cbfdf558feccb09ed', 'c454b58953ea4972926577318dd99d37'], b: [['Open', dash('d6a8a116de5d464cbfdf558feccb09ed')]], d: 'Hotline call log and the PIO-approved talking points.' },
    { k: 'pme', g: 'pio', n: 'Public Message Editor', ty: 'Survey123 form', acc: 'group', who: ['em'], in: ['em'], tag: S1, items: ['d226fd980bc3410d8080a1e0b5b0c266'], b: [['Open form', S123 + 'd226fd980bc3410d8080a1e0b5b0c266']], d: 'Draft and publish public emergency messages.' },
    { k: 'pem', g: 'pio', n: 'Public Emergency Messaging', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], items: ['1f7109f7ea864feaa1ea309f0e98ecd2', '248686ad7fca4f7c9fcfe45047321f24'], b: [['Current', dash('1f7109f7ea864feaa1ea309f0e98ecd2')], ['History', dash('248686ad7fca4f7c9fcfe45047321f24')]], d: 'Current public messages and their status, plus message history.' },
    { k: 'pim', g: 'pio', n: 'Public Information Map', ty: 'Map app', acc: 'group', who: ['em'], in: [], items: ['0ff7142d48844c24a381699cbcabbfcd'], b: [['Open', inst('media', '0ff7142d48844c24a381699cbcabbfcd')]], d: 'Incident map for the public, kept internal until release.' },
    { k: 'rpp', g: 'pio', n: 'Responders & Partners page', ty: 'Hub page', acc: 'county', who: ['em'], in: [], items: ['afdc898445974a1383e40815c1d3d596'], b: [['Open', HUB + '/pages/responders']], d: 'Starting page for first responders and partner agencies on the county site.' },
    { k: 'eb', g: 'pio', n: 'Everbridge Alerts (BOCO ALERT)', ty: 'Outside service', acc: 'own', who: [], in: [], b: [['Manager Portal', 'https://manager.everbridge.net'], ['Public sign-up', 'https://member.everbridge.net/index/76864345341996']], d: 'Send BOCO ALERT notifications from the Manager Portal. Residents sign up on the public portal; current alerts show on bocoem.org.' },

    // ---------- BEACON phone & iPad apps (TestFlight pilot) ----------
    { k: 'acb', g: 'apps', n: 'BEACON Command Board app', ty: 'iPad / iPhone app', acc: 'pilot', who: R4, in: [], d: 'The Command Board as an app for truck iPads and phones. Signs in with a BEACON setup code (no ArcGIS login), keeps working with no signal and adds scene photos.' },
    { k: 'amci', g: 'apps', n: 'BEACON MCI Board app', ty: 'iPad / iPhone app', acc: 'pilot', who: ['em', 'ems', 'fire'], in: [], d: 'Triage by tag or barcode, transport, hospital board and patient report on the iPad. Setup code sign-in; patient names only for MCI Command and above.' },
    { k: 'abeacon', g: 'apps', n: 'BEACON app', ty: 'iPhone / iPad app', acc: 'pilot', who: ['all'], in: [], d: 'Field Guide, Stormwatch, the no-sign-in BEACON forms and BOCO alerts in one app.' },
    { k: 'afg', g: 'apps', n: 'EOP Field Guide app', ty: 'iPhone / iPad app', acc: 'pilot', who: ['all'], in: [], d: 'The EM Field Guide as an app that works with no signal.' },
    { k: 'asw', g: 'apps', n: 'Stormwatch Responder app', ty: 'iPhone app', acc: 'pilot', who: R4, in: [], d: 'Stormwatch Responder on the phone: map, reports, the responder forms and house checks.' },
    { k: 'app', g: 'apps', n: 'BEACON Preplans app', ty: 'iPad / iPhone app', acc: 'pilot', who: ['fire', 'em'], in: [], d: 'The Preplan Builder as an app: walk the building, tap a symbol then the spot, county building, hydrants and outline filled in, photos, drafts kept on the iPad with no signal. No sign-in; sends to an approver.' },

    // ---------- Special Operations ----------
    { k: 'uas', g: 'spec', n: 'UAS Flight Log', ty: 'Survey123 form', acc: 'open', who: ['fire'], in: ['fire'], tag: S1, note: RESP, items: ['740fbf4f0d0e4de2b320225ac09524bb'], b: [['Open form', S123 + '740fbf4f0d0e4de2b320225ac09524bb']], d: 'Log every Fire & EMS drone flight.' },
    { k: 'ctb', g: 'spec', n: 'CalTopo Base Map', ty: 'Outside service', acc: 'own', who: [], in: [], b: [['Open map', 'https://caltopo.com/m/S1PUL'], ['Join the team', 'https://caltopo.com/group/MH6791/signup/3CRG1QSUD5R2']], d: 'County CalTopo base map for SAR and swiftwater planning.' },
    { k: 'vsar', g: 'spec', n: 'Virginia SAR Hub', ty: 'Outside service', acc: 'own', who: [], in: [], b: [['Open', 'https://virginia-sarhub-vdemgis.hub.arcgis.com']], d: 'VDEM\'s statewide search and rescue resources.' },
    { k: 'nova', g: 'spec', n: 'Nova (MapNova)', ty: 'Outside service', acc: 'own', who: [], in: [], b: [['Log in', 'https://app.mapnova.com/login']], d: 'Drone mapping and imagery software.' },
    { k: 'tcal', g: 'spec', n: 'Training Calendar', ty: 'Calendar', acc: 'own', who: [], in: [], b: [['Open', 'https://www.google.com/calendar/embed?color=%23fffdfd&src=botetourttraining@gmail.com']], d: 'Swiftwater, SAR and UAS training dates.' }
  ];

  // ArcGIS items that are BEACON's but deliberately not on the directory (the audit won't flag them as missing)
  var NOT_LISTED = {
    '5ecff01e8e89459eb7a7a4d0f3ef980a': 'Feed Health dashboard: owner only',
    '988a899dd5b14ff288bff0f86c2ef416': 'Storm Follow-ups Building Official staff map (inside the Storm Follow-ups app)',
    '38090bddf2a54b04888cc81941847fa1': 'Storm Follow-ups house checks staff map (inside the Storm Follow-ups app)',
    '5e6d74ec7ec14461ae06386267056541': 'Command Post app item (the web app is listed)',
    'ccdd14fa866e4b7883f714b817407c55': 'Preplans crew builder map (kept, not used by the app since Dec 2)',
    'a15306f28560414bbbb4f48c93b9f4f6': 'this directory page'
  };

  var APP_TYPES = ['Dashboard', 'Web Experience', 'Web Mapping Application', 'Form', 'Web Map', 'Hub Page', 'QuickCapture Project', 'StoryMap'];
  var BADGE = { open: ['rz-pub', 'NO SIGN-IN'], group: ['rz-grp', 'GROUP ACCESS'], county: ['rz-org', 'COUNTY LOGIN'], own: ['rz-ext', 'OWN LOGIN'], code: ['rz-grp', 'SETUP CODE'], pilot: ['rz-ext', 'TESTFLIGHT PILOT'] };

  // ---------- rendering (pure: markdown in, markdown out) ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inRole(r) { return TOOLS.filter(function (t) { return t.in.indexOf(r) >= 0; }); }
  function whoHtml(t) {
    if (t.acc === 'own') return 'Account with that service';
    if (t.acc === 'county') return 'Any county ArcGIS account';
    if (t.who.indexOf('all') >= 0) return 'Anyone with the link';
    var chips = t.who.map(function (w) { var g = GROUPS[w]; return '<span class="rz-chip"' + (g ? ' title="' + esc(g.t) + '"' : '') + '>' + esc(g ? g.s : w) + '</span>'; }).join('');
    return chips + (t.acc === 'open' ? ' <em>(no sign-in)</em>' : t.acc === 'code' ? ' <em>(BEACON setup code)</em>' : t.acc === 'pilot' ? ' <em>(TestFlight invite from EM)</em>' : '');
  }
  function pills(t, role) {
    var p = '';
    if (t.tag) p += '<span class="rz-ph">' + esc(t.tag) + '</span>';
    if (t.acc === 'open' && !/no sign-in/i.test(t.tag || '')) p += '<span class="rz-ph">No sign-in</span>';
    if (t.only) p += '<span class="rz-ph" style="background:rgba(220,80,60,.15)">' + esc(t.only) + '</span>';
    return p;
  }
  function btns(t, cls) { return (t.b || []).map(function (b, i) { return '<a class="rz-btn' + (i ? ' rz-gh' : '') + '" href="' + esc(b[1]) + '" target="_blank" rel="noopener">' + esc(b[0]) + '</a>'; }).join(''); }
  function row(t) {
    var extra = (t.ask ? ' Opens only if you are in ' + esc(t.ask) + '; if it says you don\'t have access, ask EM to add you.' : '') + (t.note && t.acc === 'open' && !t.pub ? ' ' + esc(t.note) : '');
    return '<div class="rz-row"><div class="rz-rm"><div class="rz-rt"><b>' + esc(t.n) + '</b><span class="rz-ty">' + esc(t.ty) + '</span>' + pills(t) + '</div><p>' + esc(t.d) + extra + '</p></div>' + (t.b && t.b.length ? '<div class="rz-ra">' + btns(t) + '</div>' : '') + '</div>';
  }
  function card(t) {
    var bd = BADGE[t.acc];
    return '<div class="rz-card"><div class="rz-ct"><span class="rz-ty">' + esc(t.ty) + '</span><span class="rz-b ' + bd[0] + '">' + bd[1] + '</span></div><h4>' + esc(t.n) + '</h4><p>' + esc(t.d) + (t.note && t.acc === 'open' && !t.pub ? ' ' + esc(t.note) : '') + (t.acc === 'pilot' ? ' Ask Emergency Management for a TestFlight invite.' : '') + '</p><div class="rz-who"><span>WHO:</span> ' + whoHtml(t) + '</div>' + (t.tag ? '<div class="rz-phl"><a href="#rz-phone">' + esc(t.tag) + '</a></div>' : '') + (t.b && t.b.length ? '<div class="rz-btns">' + btns(t) + '</div>' : '') + '</div>';
  }
  function roleSection(R) {
    var list = inRole(R.r);
    var grp = R.grp.length ? '<p>Access group: ' + R.grp.map(function (g) { return '<span class="rz-chip">' + esc(GROUPS[g].t) + '</span>'; }).join(' + ') + '</p>' : '';
    return '<div class="rz-role" id="rz-r-' + R.r + '" style="--c:' + R.c + '"><div class="rz-rh"><div><span class="rz-k">YOUR TOOLS</span><h3>' + esc(R.h) + '</h3>' + grp + (R.hint ? '<p class="rz-hint">' + esc(R.hint) + '</p>' : '') + '</div><a class="rz-top" href="#rz-top">↑ Top</a></div>' + list.map(row).join('') + '</div>';
  }
  function tiles() { return ROLES.map(function (R) { return '<a class="rz-tile" href="#rz-r-' + R.r + '" style="--c:' + R.c + '"><b>' + esc(R.h) + '</b><span>' + esc(R.sub) + '</span><i>' + inRole(R.r).length + ' tools →</i></a>'; }).join(''); }
  function catalog() {
    return AREAS.map(function (a, i) {
      var list = TOOLS.filter(function (t) { return t.g === a[0]; }); if (!list.length) return '';
      return '<details class="rz-det"' + (i === 0 ? ' open' : '') + '><summary><span class="rz-arr">▸</span> <h3 class="rz-sumh" style="display:inline;font:inherit;margin:0;color:inherit;text-transform:inherit;letter-spacing:inherit">' + esc(a[1]) + ' <span class="rz-cnt">' + list.length + '</span></h3></summary><div class="rz-detb"><div class="rz-grid">' + list.map(card).join('') + '</div></div></details>';
    }).join('');
  }
  function gtab() {
    return Object.keys(GROUPS).map(function (k) { var g = GROUPS[k]; return '<div><span class="rz-chip">' + esc(g.s) + '</span><b>' + esc(g.t) + '</b><p>' + esc(g.d) + '</p></div>'; }).join('') +
      '<div><span class="rz-chip">BEACON apps</span><b>BEACON setup code (no ArcGIS login)</b><p>Command Board and MCI Board apps and the Users page. Your chief, a user manager or EM issues the code.</p></div>';
  }
  var OFFLINE = '<div class="rz-row"><div class="rz-rm"><div class="rz-rt"><b>Works with no signal</b></div><p>BEACON web apps (Command Post, Command Board, EM Ops, Hotline, Check-In, MCI, Reunification) open and keep working offline once you have opened them on that device while connected. Changes wait on the device and send by themselves when the signal is back; a pill at the bottom left shows what is waiting. Don\'t sign out or clear the browser until it is empty. Survey123 forms work offline in the Survey123 field app.</p></div></div>';

  // Rebuild every generated part of the directory page. Everything else on the page (hero, phone setup, kiosk, footer) is kept.
  function render(md) {
    // 1. role tiles
    var a = md.indexOf('<div class="rz-tiles">'); if (a < 0) throw new Error('directory page: no role tiles');
    var b = md.indexOf('</div>', a); md = md.slice(0, a) + '<div class="rz-tiles">' + tiles() + md.slice(b);
    // 2. role sections: from the first role section to the section that follows them
    var r0 = md.indexOf('<div class="rz-role"'); if (r0 < 0) throw new Error('directory page: no role sections');
    var sec = md.lastIndexOf('<div class="rz-sec">', r0); if (sec < 0 || md.slice(sec + 20, r0).trim()) throw new Error('directory page: role sections not where expected');
    var nextSec = md.indexOf('<div class="rz-sec"', r0); if (nextSec < 0) throw new Error('directory page: nothing after the role sections');
    md = md.slice(0, sec) + '<div class="rz-sec">' + ROLES.map(roleSection).join('') + '</div>\n' + md.slice(nextSec);
    // 3. All tools catalog: everything after the section header up to the end of that section
    var c0 = md.indexOf('id="rz-catalog"'); if (c0 < 0) throw new Error('directory page: no catalog');
    var hdrEnd = md.indexOf('</div>', md.indexOf('class="rz-sh"', c0)) + 6;
    var cEnd = md.indexOf('<div class="rz-sec"', hdrEnd); if (cEnd < 0) throw new Error('directory page: nothing after the catalog');
    md = md.slice(0, hdrEnd) + catalog() + '</div>\n' + md.slice(cEnd);
    // 4. offline note in phone setup
    var ps = md.indexOf('<span id="cpS-offline"></span>'), pe = md.indexOf('<span id="cpE-offline"></span>');
    if (ps >= 0 && pe > ps) md = md.slice(0, ps) + '<span id="cpS-offline"></span>' + OFFLINE + md.slice(pe);
    // 5. access group table
    var g0 = md.indexOf('<div class="rz-gtab">'); if (g0 < 0) throw new Error('directory page: no access table');
    var depth = 0, re = /<div\b|<\/div>/g, m, gEnd = -1; re.lastIndex = g0;
    while ((m = re.exec(md))) { depth += m[0] === '</div>' ? -1 : 1; if (!depth) { gEnd = m.index + 6; break; } }
    md = md.slice(0, g0) + '<div class="rz-gtab">' + gtab() + '</div>' + md.slice(gEnd);
    return md;
  }
  function balanced(html) { return (html.match(/<div\b/g) || []).length === (html.match(/<\/div>/g) || []).length; }

  // ---------- checks ----------
  // The list itself (no ArcGIS needed)
  function lint() {
    var errs = [], keys = {};
    TOOLS.forEach(function (t) {
      if (keys[t.k]) errs.push('duplicate key ' + t.k); keys[t.k] = 1;
      if (!AREAS.some(function (a) { return a[0] === t.g; })) errs.push(t.k + ': unknown area ' + t.g);
      if (!BADGE[t.acc]) errs.push(t.k + ': unknown access ' + t.acc);
      if (t.acc !== 'pilot' && !(t.b || []).length) errs.push(t.k + ': no link');
      (t.b || []).forEach(function (b) { if (!/^https:\/\//.test(b[1])) errs.push(t.k + ': link not https: ' + b[1]); });
      t.who.forEach(function (w) { if (w !== 'all' && !GROUPS[w]) errs.push(t.k + ': unknown group ' + w); });
      t.in.forEach(function (r) {
        if (!ROLE_GROUPS[r]) { errs.push(t.k + ': unknown role section ' + r); return; }
        if (r === 'all') { if (!(t.acc === 'open' && t.pub)) errs.push(t.k + ': listed under Everyone but is not a public no-sign-in tool'); return; }
        var ok = t.acc === 'open' || t.who.indexOf('all') >= 0 || ROLE_GROUPS[r].some(function (g) { return t.who.indexOf(g) >= 0; });
        if (!ok) errs.push(t.k + ': listed for ' + r + ' but that group can\'t open it');
      });
      if (t.pub && t.acc !== 'open') errs.push(t.k + ': public but not no-sign-in');
      if (t.acc === 'open' && !t.pub && t.in.indexOf('all') >= 0) errs.push(t.k + ': responder-only tool under Everyone');
      (t.items || []).forEach(function (id) { if (!/^[0-9a-f]{32}$/.test(id)) errs.push(t.k + ': bad item id ' + id); });
    });
    ROLES.forEach(function (R) { if (!inRole(R.r).length) errs.push('role ' + R.r + ' lists nothing'); });
    return errs;
  }
  // Against ArcGIS: info = { itemId: { access, groups: [group titles], title } } for every item in the catalog,
  // owned = [{ id, title, type, access }] for the owner's apps/maps/forms (to find BEACON items missing from the page)
  function audit(info, owned) {
    var out = [], listed = {};
    TOOLS.forEach(function (t) {
      (t.items || []).forEach(function (id, i) {
        listed[id] = 1; var x = info[id];
        if (!x) { out.push('✗ ' + t.n + ': item ' + id + ' not found'); return; }
        var main = i === 0;
        if (t.acc === 'open' && main && x.access !== 'public') out.push('✗ ' + t.n + ': marked no sign-in but ArcGIS sharing is ' + x.access);
        if (t.acc === 'group' && x.access === 'public') out.push('✗ ' + t.n + (main ? '' : ' (' + x.title + ')') + ': marked group access but the item is public');
        if (t.acc === 'group' && x.access === 'private') out.push('✗ ' + t.n + (main ? '' : ' (' + x.title + ')') + ': item is private (nobody else can open it)');
        if (t.acc === 'group') {
          t.who.forEach(function (w) { var g = GROUPS[w]; if (g && x.access !== 'public' && x.access !== 'org' && x.groups.indexOf(g.t) < 0) out.push('✗ ' + t.n + (main ? '' : ' (' + x.title + ')') + ': says ' + g.s + ' can open it, but it isn\'t shared with ' + g.t); });
          if (main) x.groups.forEach(function (gt) { var k = Object.keys(GROUPS).find(function (q) { return GROUPS[q].t === gt; }); if (k && t.who.indexOf(k) < 0) out.push('• ' + t.n + ': also shared with ' + gt + ' (not shown on the page)'); });
        }
      });
    });
    (owned || []).forEach(function (o) {
      if (listed[o.id] || NOT_LISTED[o.id]) return;
      if (/^BEACON\b/i.test(o.title) && o.access !== 'private' && APP_TYPES.indexOf(o.type) >= 0) out.push('? ' + o.title + ' (' + o.type + ', ' + o.access + ') is a BEACON item but is not on the directory');
    });
    return out;
  }

  var api = { TOOLS: TOOLS, GROUPS: GROUPS, ROLES: ROLES, AREAS: AREAS, NOT_LISTED: NOT_LISTED, render: render, balanced: balanced, lint: lint, audit: audit, inRole: inRole };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.CP = root.CP || {}; root.CP.ops = root.CP.ops || {}; root.CP.ops.catalog = api; root.BEACON_CATALOG = api; }
})(typeof window !== 'undefined' ? window : globalThis);
