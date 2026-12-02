/* BEACON preplan symbols: one small pictogram set used everywhere a preplan is drawn
   (Preplan Builder, the Preplans app, Preplan Review and its printout, the Command Board).
   Each symbol is a 24-unit SVG badge: a colored shape by category with a white (or dark) pictogram,
   a white rim and a dark edge so it reads on aerial imagery without labels.
   Shapes carry meaning: circle = access/systems/utilities, rounded square = fire protection,
   triangle = hazard, diamond = hazmat storage, ICS command symbols keep their ICS forms. */
(function (root) {
  'use strict';
  var RED = '#D7262E', GRN = '#1E9E5A', AMB = '#F2A900', SLT = '#5B6B80', YEL = '#F5C400', ORG = '#EF7A1A', BLU = '#1F7AE0', NAVY = '#1559B8', BLK = '#111111', GRY = '#7C8A9C';
  // code: [shape, fill, glyph color, glyph svg (24x24 box)]
  var S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  var F = 'fill="currentColor"';
  var G = {
    entry: ['circle', GRN, '#fff', '<path ' + S + ' d="M14 5h4v14h-4"/><path ' + S + ' d="M5 12h8M10 8.5l3.5 3.5-3.5 3.5"/>'],
    fdc: ['square', RED, '#fff', '<path ' + S + ' d="M12 20v-6l-5-5M12 14l5-5"/><circle cx="7" cy="7.5" r="2.3" ' + F + '/><circle cx="17" cy="7.5" r="2.3" ' + F + '/>'],
    standpipe: ['square', RED, '#fff', '<path ' + S + ' d="M9 4v16M9 11h5"/><circle cx="16" cy="11" r="2.4" ' + F + '/>'],
    riser: ['square', RED, '#fff', '<path ' + S + ' d="M12 4v7M7.5 11h9M9 14l-1.5 3.5M12 14v4M15 14l1.5 3.5"/>'],
    facp: ['square', RED, '#fff', '<path ' + S + ' d="M7 16V11a5 5 0 0 1 10 0v5l1.5 1.5h-13Z"/><path ' + S + ' d="M10.5 19.5h3"/>'],
    knox: ['circle', AMB, '#111', '<circle cx="9" cy="12" r="3.4" ' + S + '/><path ' + S + ' d="M12.4 12H19M16.5 12v3M19 12v2.4"/>'],
    elev: ['circle', SLT, '#fff', '<rect x="6.5" y="4.5" width="11" height="15" rx="1.5" ' + S + '/><path ' + F + ' d="M12 7l2.6 3.4H9.4ZM12 17l-2.6-3.4h5.2Z"/>'],
    stair: ['circle', SLT, '#fff', '<path ' + S + ' d="M5 18h4v-4h4v-4h4V6h2"/>'],
    roof: ['circle', GRN, '#fff', '<path ' + S + ' d="M8.5 4v16M15.5 4v16M8.5 8h7M8.5 12h7M8.5 16h7"/>'],
    ug: ['circle', YEL, '#111', '<path ' + F + ' d="M12 3.5c.7 3-3.6 4.6-3.6 9.1a3.6 3.6 0 0 0 7.2 0c0-1.6-.8-2.7-1.4-3.4.1 1.4-.6 2.4-1.5 2.6.6-2.6-.5-5.6-.7-8.3Z"/>'],
    ue: ['circle', ORG, '#fff', '<path ' + F + ' d="M13.5 3 6.5 13.5h5L10.5 21l7-10.5h-5Z"/>'],
    uw: ['circle', BLU, '#fff', '<path ' + F + ' d="M12 4.5s-5 5.6-5 9a5 5 0 0 0 10 0c0-3.4-5-9-5-9Z"/><path stroke="' + BLU + '" stroke-width="2" stroke-linecap="round" fill="none" d="M10 14.5h4"/>'],
    gen: ['circle', ORG, '#fff', '<circle cx="12" cy="12" r="6.5" ' + S + '/><path ' + S + ' d="M8.5 12c1-2 2.3-2 3.5 0s2.5 2 3.5 0"/>'],
    solar: ['tri', YEL, '#111', '<path ' + S.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M7 18.5 9 12.5h8l-2 6ZM12.3 12.5l-1.7 6M8 15.5h8"/>'],
    ess: ['tri', YEL, '#111', '<rect x="7.5" y="12" width="9" height="6.5" rx="1" ' + S.replace('stroke-width="2.2"', 'stroke-width="1.8"') + '/><path ' + S.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M16.5 14.3h1.2M12.6 13.3l-1.5 2.4h2l-1.5 2.4"/>'],
    o2: ['tri', YEL, '#111', '<text x="12" y="18.6" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="7.4" ' + F + '>O2</text>'],
    haz: ['tri', YEL, '#111', '<path ' + S + ' d="M12 10v4.2"/><circle cx="12" cy="17.3" r="1.25" ' + F + '/>'],
    exp: ['tri', YEL, '#111', '<path ' + S.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M8 18.5v-5l3-2.3 3 2.3v5ZM15 12.5l2.3 2.3M17.3 12.5 15 14.8"/>'],
    hazstore: ['diamond', '#fff', '#111', '<path fill="#E8342A" d="M12 4.6 15.7 8.3 12 12 8.3 8.3Z"/><path fill="#1F5FBF" d="M8.3 8.3 12 12 8.3 15.7 4.6 12Z"/><path fill="#F2D21B" d="M15.7 8.3 19.4 12 15.7 15.7 12 12Z"/><path fill="#fff" stroke="#111" stroke-width=".6" d="M12 12 15.7 15.7 12 19.4 8.3 15.7Z"/>'],
    water: ['circle', NAVY, '#fff', '<path ' + F + ' d="M9.2 9.2a2.8 2.8 0 0 1 5.6 0h1v1.6h-.6v6.6h1.2v1.8H7.6v-1.8h1.2v-6.6h-.6V9.2Z"/><path ' + F + ' d="M6 12.2h2.2v2.2H6zM15.8 12.2H18v2.2h-2.2z"/>'],
    dump: ['circle', NAVY, '#fff', '<path ' + S + ' d="M5.5 9v7.5h13V9"/><path ' + S + ' d="M7.5 12.3c1.1-1 2.2-1 3.3 0s2.2 1 3.3 0 2.2-1 3.3 0"/>'],
    stg: ['ring', BLK, BLK, '<text x="12" y="16.3" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="11" ' + F + '>S</text>'],
    lz: ['solid', BLK, '#fff', '<text x="12" y="16.3" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="11" ' + F + '>H</text>'],
    icp: ['icp', BLK, BLK, ''],
    note: ['circle', GRY, '#fff', '<path ' + S + ' d="M14.5 6.5l3 3L10 17H7v-3Z"/>']
  };
  var SIDE = { A: ['#E8342A', '#fff'], B: ['#F4F4F4', '#111'], C: ['#2C8BE8', '#fff'], D: ['#22A35A', '#fff'] };
  function wrap(px, inner, title) { return '<svg class="ppsym" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + px + '" height="' + px + '" aria-hidden="true">' + (title ? '<title>' + title + '</title>' : '') + inner + '</svg>'; }
  function shape(sh, fill) {
    var edge = 'stroke="#0b1320" stroke-width="1"', rim = 'stroke="#fff" stroke-width="1.6"';
    if (sh === 'square') return '<rect x="1.6" y="1.6" width="20.8" height="20.8" rx="4.5" fill="#0b1320"/><rect x="2.6" y="2.6" width="18.8" height="18.8" rx="3.8" fill="' + fill + '" ' + rim + '/>';
    if (sh === 'tri') return '<path d="M12 1.2 23.2 21.6H.8Z" fill="#0b1320" stroke-linejoin="round"/><path d="M12 3.4 21.3 20.4H2.7Z" fill="' + fill + '" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>';
    if (sh === 'diamond') return '<path d="M12 .8 23.2 12 12 23.2.8 12Z" fill="#0b1320"/><path d="M12 2.6 21.4 12 12 21.4 2.6 12Z" fill="' + fill + '"/>';
    if (sh === 'ring') return '<circle cx="12" cy="12" r="10.8" fill="#0b1320"/><circle cx="12" cy="12" r="9.4" fill="#fff" stroke="' + fill + '" stroke-width="2.4"/>';
    if (sh === 'solid') return '<circle cx="12" cy="12" r="10.8" fill="#fff"/><circle cx="12" cy="12" r="9.4" fill="' + fill + '"/>';
    if (sh === 'icp') return '<rect x="1.5" y="3.5" width="21" height="17" fill="#0b1320"/><rect x="2.7" y="4.7" width="18.6" height="14.6" fill="#fff"/><path d="M21.3 4.7v14.6H2.7Z" fill="#111"/>';
    return '<circle cx="12" cy="12" r="10.9" fill="#0b1320"/><circle cx="12" cy="12" r="9.8" fill="' + fill + '" ' + rim + '/>';
  }
  var PPSYM = {
    has: function (code) { return !!(G[code] || /^side_[abcd]$/.test(code)); },
    color: function (code) { var m = /^side_(\w)$/.exec(code || ''); if (m) return SIDE[m[1].toUpperCase()][0]; return (G[code] || G.note)[1]; },
    // inner SVG markup (24-unit box) for embedding in another SVG
    inner: function (code) {
      var m = /^side_(\w)$/.exec(code || '');
      if (m) { var c = SIDE[m[1].toUpperCase()]; return '<circle cx="12" cy="12" r="10.9" fill="#0b1320"/><circle cx="12" cy="12" r="9.8" fill="' + c[0] + '" stroke="#fff" stroke-width="1.6"/><text x="12" y="16.4" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,Arial,sans-serif" font-weight="800" font-size="12.5" fill="' + c[1] + '">' + m[1].toUpperCase() + '</text>'; }
      var g = G[code] || G.note, tf = g[0] === 'tri' ? ' transform="translate(2.4 3.4) scale(.8)"' : ''; return shape(g[0], g[1]) + '<g style="color:' + g[2] + '" color="' + g[2] + '"' + tf + '>' + g[3] + '</g>';
    },
    svg: function (code, px, title) { return wrap(px || 24, PPSYM.inner(code), title); },
    codes: Object.keys(G)
  };
  root.PPSYM = PPSYM;
})(typeof window !== 'undefined' ? window : globalThis);
