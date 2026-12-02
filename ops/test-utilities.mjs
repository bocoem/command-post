// node ops/test-utilities.mjs — checks the OpenStreetMap/federal → layer sorting in ops/utilities.js
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const UT = require('./utilities.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const g = (pts) => pts.map(([lon, lat]) => ({ lon, lat }));
const sq = g([[-79.9, 37.38], [-79.89, 37.38], [-79.89, 37.37], [-79.9, 37.37], [-79.9, 37.38]]);
const els = [
  { type: 'way', id: 1, tags: { power: 'line', voltage: '765000', operator: 'American Electric Power', name: 'Cloverdale - Joshua Falls', cables: '3' }, geometry: g([[-79.9, 37.37], [-79.8, 37.4]]) },
  { type: 'way', id: 2, tags: { power: 'line', voltage: '69000', operator: 'Appalachian Power Company' }, geometry: g([[-79.9, 37.45], [-79.8, 37.5]]) },
  { type: 'way', id: 3, tags: { power: 'line', voltage: '34500' }, geometry: g([[-79.9, 37.3], [-79.8, 37.38]]) },
  { type: 'way', id: 4, tags: { power: 'minor_line' }, geometry: g([[-79.5, 37.5], [-79.51, 37.52]]) },
  { type: 'node', id: 5, lat: 37.4, lon: -79.85, tags: { power: 'tower', height: '45 m' } },
  { type: 'node', id: 6, lat: 37.41, lon: -79.86, tags: { power: 'pole' } },
  { type: 'way', id: 7, tags: { power: 'substation', name: 'Cloverdale East Substation', operator: 'American Electric Power', voltage: '500000;345000' }, geometry: sq },
  { type: 'node', id: 8, lat: 37.38, lon: -79.89, tags: { power: 'transformer' } },
  { type: 'node', id: 9, lat: 37.38, lon: -79.89, tags: { power: 'busbar' } },
  { type: 'way', id: 10, tags: { man_made: 'pipeline', substance: 'gas', operator: 'Roanoke Gas Company', location: 'underground' }, geometry: g([[-79.81, 37.69], [-79.9, 37.4]]) },
  { type: 'way', id: 11, tags: { man_made: 'pipeline', substance: 'water' }, geometry: g([[-79.81, 37.5], [-79.82, 37.51]]) },
  { type: 'node', id: 12, lat: 37.6, lon: -79.85, tags: { marker: 'post', utility: 'gas', operator: 'Columbia Gas Transmission, LLC' } },
  { type: 'node', id: 13, lat: 37.5, lon: -79.88, tags: { man_made: 'mast' } },
  { type: 'node', id: 14, lat: 37.37, lon: -79.92, tags: { man_made: 'tower', 'tower:type': 'communication', name: 'WARL-AM (Cloverdale)' } },
  { type: 'node', id: 15, lat: 37.5, lon: -79.8, tags: { man_made: 'tower', 'tower:type': 'bell_tower' } },
  { type: 'way', id: 16, tags: { man_made: 'water_tower' }, geometry: g([[-79.91, 37.44], [-79.911, 37.44], [-79.911, 37.441], [-79.91, 37.44]]) },
  { type: 'node', id: 17, lat: 37.36, lon: -79.93, tags: { man_made: 'storage_tank', content: 'water' } },
  { type: 'node', id: 18, lat: 37.36, lon: -79.93, tags: { man_made: 'storage_tank', content: 'fuel' } },
  { type: 'way', id: 19, tags: { man_made: 'wastewater_plant' }, geometry: sq },
  { type: 'node', id: 20, lat: 37.4, lon: -79.9, tags: { telecom: 'exchange', operator: 'Brightspeed' } },
  { type: 'relation', id: 21, tags: { power: 'substation', type: 'multipolygon' }, members: [{ role: 'outer', geometry: g([[-79.9, 37.38], [-79.89, 37.38], [-79.89, 37.37]]) }, { role: 'outer', geometry: g([[-79.89, 37.37], [-79.9, 37.37], [-79.9, 37.38]]) }] },
  { type: 'way', id: 1, tags: { power: 'line' }, geometry: g([[0, 0], [1, 1]]) } // duplicate id → ignored
];
const L = UT.fromOverpass({ elements: els }, 1);
const by = (k) => L[k].map((f) => f.attributes);
ok(L.eLines.length === 4, 'four power lines (duplicate ignored)');
ok(by('eLines')[0].asset_class === 'Transmission' && by('eLines')[0].max_kv === 765 && by('eLines')[0].operator === 'Appalachian Power (AEP)', '765 kV = transmission, AEP name normalised');
ok(by('eLines')[1].asset_class === 'Sub-transmission' && by('eLines')[1].voltage_kv === '69', '69 kV = sub-transmission');
ok(by('eLines')[2].voltage_kv === '34.5' && by('eLines')[2].asset_class === 'Sub-transmission', '34.5 kV kept with decimal');
ok(by('eLines')[3].asset_class === 'Distribution', 'minor line = distribution');
ok(L.eStruct.length === 2 && by('eStruct')[0].height_m === 45, 'tower + pole, height parsed');
ok(L.eSubs.length === 2 && L.eSubs[0].geometry.rings[0].length === 5, 'substation footprint from way and from joined relation');
ok(L.eFac.filter((a) => a.attributes.asset_type === 'Substation').length === 2 && L.eFac.some((a) => a.attributes.asset_type === 'Transformer'), 'substation points + transformer; busbar skipped');
ok(L.pLines.length === 2 && by('pLines')[0].sector === 'Energy - Gas and Liquids' && by('pLines')[1].sector === 'Water and Wastewater', 'gas vs water pipeline sectors');
ok(L.pFac.length === 2 && by('pFac').some((a) => a.asset_type === 'Pipeline marker') && by('pFac').some((a) => a.asset_type === 'Storage tank'), 'pipeline marker + fuel tank');
ok(L.cSites.length === 3 && !by('cSites').some((a) => /bell/.test(a.asset_type)) && by('cSites').some((a) => a.asset_type === 'Telephone exchange'), 'mast, tower, exchange; bell tower dropped');
ok(L.wFac.length === 3 && by('wFac').some((a) => a.asset_type === 'Water tower') && by('wFac').some((a) => a.asset_type === 'Wastewater treatment plant'), 'water tower, tank, wastewater plant');
ok(Object.values(L).every((rows) => rows.every((r) => r.attributes.sector && r.attributes.lifeline && r.attributes.asset_id.startsWith('osm:'))), 'every row has sector, lifeline, asset id');
const ring = L.eSubs[0].geometry.rings[0]; let s = 0; for (let i = 0; i < ring.length - 1; i++) s += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
ok(s > 0, 'outer ring clockwise for ArcGIS');

const F = UT.fromFederal({
  hifldLines: [{ attributes: { ID: '1', OWNER: 'APPALACHIAN POWER CO', VOLTAGE: 138, VOLT_CLASS: '100-161', STATUS: 'IN SERVICE', TYPE: 'AC; OVERHEAD', SUB_1: 'CLOVERDALE', SUB_2: 'TAP1', VAL_DATE: 1553472000000 }, geometry: { paths: [[[0, 0], [1, 1]]] } }, { attributes: { ID: '2', OWNER: 'NOT AVAILABLE', VOLTAGE: -999999 }, geometry: { paths: [[[0, 0], [1, 1]]] } }],
  eiaGas: [{ attributes: { FID: 3, TYPEPIPE: 'Interstate', Operator: 'Columbia Gas Trans Co', Status: 'Operating' }, geometry: { paths: [[[0, 0], [1, 1]]] } }],
  fccCell: [{ attributes: { UniqSysID: 'a', Licensee: 'Cellco Partnership', Callsign: 'K1', LocAdd: 'TINKER MTN', AllStruc: 36, LicStatus: 'A' }, geometry: { x: -79.9, y: 37.37 } }, { attributes: { UniqSysID: 'b', Licensee: 'Cellco Partnership', Callsign: 'K1', LocAdd: 'dup' }, geometry: { x: -79.9, y: 37.37 } }]
}, 1);
ok(F.fElec.length === 2 && F.fElec[0].attributes.name === 'Cloverdale' && F.fElec[0].attributes.operator === 'Appalachian Power (AEP)' && F.fElec[1].attributes.max_kv == null && F.fElec[1].attributes.operator === '', 'HIFLD lines: names, owner, unknown voltage');
ok(F.fPipe[0].attributes.operator === 'Columbia Gas Transmission' && F.fPipe[0].attributes.substance === 'Natural gas', 'EIA pipeline');
ok(F.cSites.length === 1 && F.cSites[0].attributes.operator === 'Verizon Wireless', 'FCC duplicates merged, licensee normalised');

const defs = UT.LAYERS.map((l, i) => UT.layerDef(l, i));
ok(defs.length === 11 && defs.every((d) => d.fields.length === UT.FIELDS.length + 2 && d.drawingInfo.renderer), '11 layers, same schema, each with a renderer');
const c = UT.clean([{ attributes: { name: 'x'.repeat(500), bogus: 1, voltage_kv: '' }, geometry: {} }])[0].attributes;
ok(c.name.length === 200 && !('bogus' in c) && !('voltage_kv' in c), 'clean trims strings, drops unknown/empty fields');
const wm = UT.webmap('https://x/FeatureServer', Object.fromEntries(UT.LAYERS.map((l, i) => [l.name, i])));
ok(wm.operationalLayers.length === 5 && wm.operationalLayers.every((g) => g.layerType === 'GroupLayer'), 'web map: 5 sector groups');
const ids = Object.fromEntries(UT.LAYERS.map((l, i) => [l.name, i]));
const before = { operationalLayers: [{ id: 'cad', title: 'CAD calls', visibility: true }, { id: UT.GROUP_ID, title: 'old copy' }], baseMap: { title: 'keep me' }, applicationProperties: { x: 1 } };
const after = UT.addGroup(before, 'https://x/FeatureServer', ids);
const grp = after.operationalLayers[after.operationalLayers.length - 1];
ok(after.operationalLayers.length === 2 && after.operationalLayers[0].id === 'cad' && after.baseMap.title === 'keep me' && after.applicationProperties.x === 1, 'addGroup keeps the map as it was and replaces an older copy');
ok(grp.id === UT.GROUP_ID && grp.visibility === false && grp.layerType === 'GroupLayer', 'utility group added on top, switched off');
const leaves = grp.layers.flatMap((g) => g.layers);
ok(leaves.length === 11 && leaves.find((l) => /Electric_Structures/.test(l.id)).visibility === false && grp.layers.find((g) => g.title === 'Federal reference').visibility === false, '11 layers inside; towers/poles and federal start off inside the group');
ok(before.operationalLayers.length === 2 && before.operationalLayers[1].title === 'old copy', 'input map not changed in place');
ok(UT.MAPS.length === 18 && new Set(UT.MAPS.map((m) => m[0])).size === 18, '18 target maps, no duplicates');
const someCounty = UT.COUNTY.slice(0, 3), pubUrls = UT.webmap('https://x/FeatureServer', ids, someCounty).operationalLayers.flatMap((g) => g.layers).map((l) => l.url);
ok(pubUrls.length === 14 && pubUrls.filter((u) => !u.startsWith('https://x/')).length === 3, 'public map: 11 utility layers plus only the county layers passed in');
ok(UT.webmap('https://x/FeatureServer', ids).operationalLayers.flatMap((g) => g.layers).length === 11 + UT.COUNTY.length, 'staff map: all county layers by default');
ok(UT.PUBLIC_MAPS.length >= 1 && UT.PUBLIC_MAPS.every((p) => !UT.MAPS.some((m) => m[0] === p[0])), 'public maps kept apart from the staff map list');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
