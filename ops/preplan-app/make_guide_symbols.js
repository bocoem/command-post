// Fire Preplans field guide (guide.html) pictures.
// Experience Builder's code embed escapes inline <svg>, so the guide shows pictures as <img> files served by beacon-web:
//   ppsym/<code>.svg  one file per preplan map symbol, drawn by pp_symbols.js (same as the maps and printout)
//   ppsym/sides.svg, ppsym/nfpa.svg  the guide's two diagrams
// This script writes those files and rebuilds the "What goes on the map" key in guide.html.
// Run from the repo root after any change to pp_symbols.js or the guide's diagrams:
//   node ops/preplan-app/make_guide_symbols.js
// then republish the guide widget in the Fire Preplans app (see README).
const fs = require('fs');
global.window = {}; require('../../pp_symbols.js'); const P = window.PPSYM;
const WEB = 'https://beacon-web.dmurray-5fa.workers.dev/ppsym/';
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
fs.mkdirSync('ppsym', { recursive: true });
P.codes.forEach(c => fs.writeFileSync('ppsym/' + c + '.svg', XML + P.svg(c, 48, c).replace(/<title>[^<]*<\/title>/, '')));

const gp = 'ops/preplan-app/guide.html'; let g = fs.readFileSync(gp, 'utf8');

// the two diagrams: lift inline <svg> out to files (first run), then point <img> at them
function lift(viewBox, file, alt, style) {
  const re = new RegExp('<svg viewBox="' + viewBox + '"[\\s\\S]*?<\\/svg>');
  const m = g.match(re); if (!m) return;
  let svg = m[0].replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/ style="[^"]*"/, '').replace(/ role="img"/, '').replace(/ aria-label="[^"]*"/, '');
  fs.writeFileSync('ppsym/' + file, XML + svg);
  g = g.replace(re, '<img src="' + WEB + file + '" alt="' + alt + '" style="' + style + '">');
}
lift('0 0 300 190', 'sides.svg', 'Building sides: A is the address side, then B, C and D go clockwise', 'width:100%;max-width:360px;display:block;margin:4px auto 10px');
lift('0 0 120 120', 'nfpa.svg', 'NFPA 704 diamond: blue health on the left, red fire on top, yellow instability on the right, white special at the bottom', 'width:120px;height:120px;flex:none');

// the symbol key
const groups = [
  ['Fire protection (red squares)', [['fdc', 'Fire dept connection'], ['standpipe', 'Standpipe'], ['riser', 'Sprinkler riser'], ['facp', 'Alarm panel'], ['knox', 'Knox box (Protected only)']]],
  ['Access and building systems', [['entry', 'Entry'], ['stair', 'Stairs'], ['elev', 'Elevator'], ['roof', 'Roof access']]],
  ['Utilities and power', [['ug', 'Gas shutoff'], ['ue', 'Electric shutoff'], ['uw', 'Water shutoff'], ['gen', 'Generator'], ['solar', 'Solar disconnect'], ['ess', 'Battery storage (ESS)']]],
  ['Hazards (yellow triangles)', [['haz', 'Hazard'], ['exp', 'Explosion risk'], ['o2', 'Oxygen'], ['hazstore', 'Hazmat storage (NFPA 704)']]],
  ['Water supply', [['water', 'Hydrant'], ['dump', 'Draft or dump site']]],
  ['Incident (ICS shapes)', [['stg', 'Staging'], ['lz', 'Landing zone'], ['icp', 'Command post'], ['note', 'Note']]]];
let k = '<!--symkey--><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px 18px">';
for (const [title, items] of groups) {
  k += '<div><div style="font-size:12px;font-weight:800;letter-spacing:.1em;color:#9fb0c6;text-transform:uppercase;margin-bottom:6px">' + title + '</div>';
  for (const [c, n] of items) {
    if (!P.has(c)) throw new Error('no symbol ' + c);
    k += '<div style="display:flex;align-items:center;gap:10px;margin:5px 0;font-size:15px;color:#d3dbe6"><img src="' + WEB + c + '.svg" alt="" width="30" height="30" style="flex:none;width:30px;height:30px">' + n + '</div>';
  }
  k += '</div>';
}
k += '</div><div style="margin-top:10px;font-size:14px;color:#9fb0c6">On the maps the symbols stay small. Names show when you zoom in close; tap any symbol for its details.</div><!--/symkey-->';
const a = g.indexOf('<div style="display:grid;grid-template-columns:repeat(auto-fit'), a2 = g.indexOf('<!--symkey-->');
const start = a2 >= 0 ? a2 : a;
const endMark = a2 >= 0 ? g.indexOf('<!--/symkey-->') + '<!--/symkey-->'.length : g.indexOf('</div>', g.indexOf('On the maps the symbols stay small')) + 6;
if (start < 0 || endMark < start) throw new Error('key not found');
g = g.slice(0, start) + k + g.slice(endMark);
if (/<svg/i.test(g)) throw new Error('inline svg left in guide.html');
fs.writeFileSync(gp, g);
console.log('ppsym files:', fs.readdirSync('ppsym').length);
