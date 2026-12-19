// Bygger data/usa.json, kartan till USA-versionen av Kluriga kartan.
//
// Källor: delstaterna från US Census Bureau (cartographic boundary) via npm-paketet
// us-atlas, floderna, sjöarna och grannländerna från Natural Earth.
//
// Kör i en mapp där d3-geo, topojson-client, topojson-simplify och us-atlas
// är installerade, med Natural Earths GeoJSON-filer i ne/:
//   ne_10m_rivers_lake_centerlines, ne_10m_lakes, ne_50m_admin_0_countries
//   node usa-karta.mjs > usa.json
//
// Projektionen är Albers USA (som d3:s geoAlbersUsa): de 48 sammanhängande
// staterna i en konisk ytriktig projektion, Alaska i en mindre skala och
// Hawaii i en egen ruta nere till vänster. 1 kartenhet är ungefär 3 km.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(process.cwd() + '/');
const d3 = require('d3-geo');
const topo = require('topojson-client');
const simp = require('topojson-simplify');

const K = 1800; // skala
const EPS = 1e-6;

// ---------- Projektionen ----------

const lower48 = d3.geoAlbers().scale(K).translate([0, 0]);
const alaska = d3.geoConicEqualArea().rotate([154, 0]).center([-2, 58.5]).parallels([55, 65]).scale(K * 0.35).translate([-0.307 * K, 0.201 * K]);
const hawaii = d3.geoConicEqualArea().rotate([157, 0]).center([-3, 19.9]).parallels([8, 18]).scale(K).translate([-0.205 * K, 0.212 * K]);
const BOX = {
  alaska: [[-0.425 * K, 0.12 * K], [-0.214 * K, 0.234 * K]],
  hawaii: [[-0.214 * K, 0.166 * K], [-0.115 * K, 0.234 * K]],
};
const projFor = (name) => (name === 'Alaska' ? alaska : name === 'Hawaii' ? hawaii : lower48);

// En geometri genom en projektion → lista av delbanor (punktlistor).
function rings(geom, proj, clip = null) {
  const p = clip ? proj.clipExtent(clip) : proj.clipExtent(null);
  const out = [];
  let cur = null;
  const ctx = {
    moveTo(x, y) {
      cur = [[x, y]];
      out.push(cur);
    },
    lineTo(x, y) {
      cur.push([x, y]);
    },
    closePath() {
      cur.closed = true;
    },
    arc() {},
  };
  d3.geoPath(p, ctx)(geom);
  return out;
}

const ringArea = (r) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(s) / 2;
};

function inRing([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inRings = (pt, rs) => rs.reduce((a, r) => (inRing(pt, r) ? !a : a), false);

function distSeg([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function distRings(pt, rs) {
  let best = Infinity;
  for (const r of rs) {
    const n = r.length;
    const last = r.closed ? n : n - 1;
    for (let i = 0; i < last; i++) best = Math.min(best, distSeg(pt, r[i], r[(i + 1) % n]));
  }
  return best;
}

// Douglas–Peucker för linjer (floderna).
function simplifyLine(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distSeg(pts[i], pts[a], pts[b]);
      if (d > best) {
        best = d;
        at = i;
      }
    }
    if (best > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// ---------- Text i kartdatans format ----------

let OX = 0;
let OY = 0;
const r1 = (v) => Math.round(v * 10) / 10;
const num = (v) => {
  const s = String(r1(v));
  return s.replace(/^(-?)0\./, '$1.');
};
function encode(rs) {
  let o = '';
  for (const r of rs) {
    const pts = r.map(([x, y]) => [r1(x + OX), r1(y + OY)]);
    const parts = [num(pts[0][0]), num(pts[0][1])];
    const rel = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = r1(pts[i][0] - pts[i - 1][0]);
      const dy = r1(pts[i][1] - pts[i - 1][1]);
      if (dx === 0 && dy === 0) continue;
      rel.push(num(dx), num(dy));
    }
    let s = 'M' + parts.join(' ');
    if (rel.length) s += 'l' + rel.join(' ');
    if (r.closed) s += 'z';
    o += s;
  }
  return o.replace(/ -/g, '-');
}
const pt = ([x, y]) => [r1(x + OX), r1(y + OY)];

// ---------- Delstaterna ----------

const NAMES_SV = { California: 'Kalifornien' };
const PART = {
  NE: ['Connecticut', 'Maine', 'Massachusetts', 'New Hampshire', 'Rhode Island', 'Vermont', 'New Jersey', 'New York', 'Pennsylvania'],
  MW: ['Illinois', 'Indiana', 'Michigan', 'Ohio', 'Wisconsin', 'Iowa', 'Kansas', 'Minnesota', 'Missouri', 'Nebraska', 'North Dakota', 'South Dakota'],
  S: ['Delaware', 'Florida', 'Georgia', 'Maryland', 'North Carolina', 'South Carolina', 'Virginia', 'West Virginia', 'Alabama', 'Kentucky', 'Mississippi', 'Tennessee', 'Arkansas', 'Louisiana', 'Oklahoma', 'Texas'],
  W: ['Arizona', 'Colorado', 'Idaho', 'Montana', 'Nevada', 'New Mexico', 'Utah', 'Wyoming', 'Alaska', 'California', 'Hawaii', 'Oregon', 'Washington'],
};
const partOf = (name) => Object.keys(PART).find((p) => PART[p].includes(name));

const us = require('us-atlas/states-10m.json');
const pres = simp.presimplify(us, simp.sphericalTriangleArea);
const simple = simp.simplify(pres, 1.2e-7);
const geoms = simple.objects.states.geometries;
const nb = topo.neighbors(geoms);
const byFips = new Map(geoms.map((g, i) => [g.id, i]));
const DC = byFips.get('11');
const MD = byFips.get('24');

const states = [];
for (const [i, g] of geoms.entries()) {
  const name = g.properties.name;
  if (!partOf(name)) continue;
  // Washington D.C. blir en del av Maryland, så att det inte blir ett hål.
  const geom = i === MD ? topo.merge(simple, [geoms[MD], geoms[DC]]) : topo.feature(simple, g).geometry;
  let rs = rings(geom, projFor(name)).filter((r) => r.length > 3);
  const big = Math.max(...rs.map(ringArea));
  // Små öar tas bort. Hawaii behåller de stora öarna.
  rs = rs.filter((r) => ringArea(r) >= Math.min(big, name === 'Hawaii' ? 15 : 6));
  // Alaska ligger i mindre skala och har en lång kust: förenkla mer, utan grannar att skarva mot.
  if (name === 'Alaska') {
    rs = rs.map((r) => {
      const s = simplifyLine([...r, r[0]], 0.45).slice(0, -1);
      s.closed = true;
      return s;
    }).filter((r) => r.length > 3 && ringArea(r) >= 8);
  }
  const neighbors = [...new Set(nb[i].map((j) => (j === DC ? MD : j)))]
    .filter((j) => j !== i && partOf(geoms[j].properties.name))
    .map((j) => NAMES_SV[geoms[j].properties.name] ?? geoms[j].properties.name);
  states.push({ name, id: NAMES_SV[name] ?? name, part: partOf(name), rings: rs, neighbors });
}
// Ömsesidiga grannar (DC kan ha gett en sida).
for (const s of states) for (const n of s.neighbors) {
  const o = states.find((x) => x.id === n);
  if (!o.neighbors.includes(s.id)) o.neighbors.push(s.id);
}

// Ytans "mittpunkt": den punkt i den största delen som ligger längst från kanten.
function poleOf(rs) {
  const main = rs.reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a));
  const xs = main.map((p) => p[0]);
  const ys = main.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = null;
  let bestD = -1;
  for (let round = 0; round < 4; round++) {
    const n = 30;
    for (let a = 0; a <= n; a++) {
      for (let b = 0; b <= n; b++) {
        const p = [x0 + ((x1 - x0) * a) / n, y0 + ((y1 - y0) * b) / n];
        if (!inRing(p, main)) continue;
        const d = distRings(p, [main]);
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    const w = (x1 - x0) / 6;
    const h = (y1 - y0) / 6;
    [x0, x1, y0, y1] = [best[0] - w, best[0] + w, best[1] - h, best[1] + h];
  }
  return best;
}

// Fem färger, grannar aldrig lika (DSatur).
function colorize(list) {
  const color = new Map();
  const left = [...list];
  while (left.length) {
    left.sort((a, b) => {
      const sat = (s) => new Set(s.neighbors.map((n) => color.get(n)).filter((c) => c !== undefined)).size;
      return sat(b) - sat(a) || b.neighbors.length - a.neighbors.length;
    });
    const s = left.shift();
    const used = new Set(s.neighbors.map((n) => color.get(n)));
    let c = 0;
    while (used.has(c)) c++;
    if (c > 4) throw new Error('fler än fem färger');
    color.set(s.id, c);
  }
  return color;
}
const colors = colorize(states);

// Små stater i nordost får namnet ute i havet, med ett streck dit.
const LABEL_AT = {
  'Rhode Island': [40, 22],
  Connecticut: [10, 48],
  'New Jersey': [42, 14],
  Delaware: [46, 10],
  Maryland: [70, 34],
  Massachusetts: [60, -6],
  'New Hampshire': [52, -34],
  Vermont: [-26, -52],
};

// ---------- Utsträckning och förskjutning ----------

const allPts = states.flatMap((s) => s.rings.flat());
const minX = Math.min(...allPts.map((p) => p[0]));
const minY = Math.min(...allPts.map((p) => p[1]));
const maxX = Math.max(...allPts.map((p) => p[0]));
const maxY = Math.max(...allPts.map((p) => p[1]));
const PAD = 25;
OX = PAD - minX;
OY = PAD - minY;
const view = [0, 0, Math.ceil(maxX - minX + 2 * PAD), Math.ceil(maxY - minY + 2 * PAD)];

// ---------- Floderna ----------

const ne = (f) => JSON.parse(fs.readFileSync(`ne/${f}.geojson`));
const riversNE = ne('ne_10m_rivers_lake_centerlines').features;
const box = (f) => {
  const cs = f.geometry.coordinates.flat();
  const xs = cs.map((c) => c[0]);
  const ys = cs.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const pickRiver = (name, test) => riversNE.filter((f) => f.properties.name === name && test(box(f), f.properties));

// Natural Earth kallar en bit av Snake River för Columbia, så den väljs efter läget.
const RIVERS = [
  { id: 'Yukonfloden', f: pickRiver('Yukon', () => true), mouth: 'Berings hav', through: ['Alaska'], at: [62.6, -164.8] },
  { id: 'Columbiafloden', f: pickRiver('Columbia', (b, p) => p.scalerank === 3), mouth: 'Stilla havet vid Astoria', through: ['Washington', 'Oregon'], at: [46.25, -124.0] },
  {
    id: 'Snake River',
    f: [...pickRiver('Snake', () => true), ...pickRiver('Columbia', (b, p) => p.scalerank === 4)],
    mouth: 'Columbiafloden vid Pasco',
    through: ['Wyoming', 'Idaho', 'Oregon', 'Washington'],
    at: [46.2, -119.0],
  },
  { id: 'Hudsonfloden', f: pickRiver('Hudson', () => true), mouth: 'Atlanten vid New York City', through: ['New York', 'New Jersey'], at: [40.7, -74.0] },
  { id: 'Missourifloden', f: pickRiver('Missouri', () => true), mouth: 'Mississippifloden vid St. Louis', through: ['Montana', 'North Dakota', 'South Dakota', 'Nebraska', 'Iowa', 'Kansas', 'Missouri'], at: [38.8, -90.1] },
  { id: 'Ohiofloden', f: pickRiver('Ohio', () => true), mouth: 'Mississippifloden vid Cairo', through: ['Pennsylvania', 'Ohio', 'West Virginia', 'Kentucky', 'Indiana', 'Illinois'], at: [37.0, -89.15] },
  { id: 'Tennesseefloden', f: pickRiver('Tennessee', () => true), mouth: 'Ohiofloden vid Paducah', through: ['Tennessee', 'Alabama', 'Kentucky'], at: [37.07, -88.6] },
  { id: 'Coloradofloden', f: pickRiver('Colorado', (b) => b[0] < -105), mouth: 'Kaliforniaviken', through: ['Colorado', 'Utah', 'Arizona', 'Nevada', 'Kalifornien'], at: [31.8, -114.8] },
  { id: 'Arkansasfloden', f: pickRiver('Arkansas', () => true), mouth: 'Mississippifloden', through: ['Colorado', 'Kansas', 'Oklahoma', 'Arkansas'], at: [33.78, -91.07] },
  { id: 'Red River', f: pickRiver('Red', (b) => b[1] < 36), mouth: 'Mississippifloden', through: ['Texas', 'Oklahoma', 'Arkansas', 'Louisiana'], at: [31.0, -91.6] },
  { id: 'Rio Grande', f: pickRiver('Rio Grande', () => true), mouth: 'Mexikanska golfen vid Brownsville', through: ['Colorado', 'New Mexico', 'Texas'], at: [25.95, -97.15] },
  { id: 'Mississippifloden', f: pickRiver('Mississippi', () => true), mouth: 'Mexikanska golfen söder om New Orleans', through: ['Minnesota', 'Wisconsin', 'Iowa', 'Illinois', 'Missouri', 'Kentucky', 'Tennessee', 'Arkansas', 'Mississippi', 'Louisiana'], at: [29.0, -89.3] },
];

// Bara de delar som ligger i USA (eller precis på gränsen) ritas.
const allStateRings = states.flatMap((s) => s.rings);
const onLand = (p) => inRings(p, allStateRings) || distRings(p, allStateRings) < 2.5;
function clipToUS(line) {
  const out = [];
  let cur = [];
  for (const p of line) {
    if (onLand(p)) cur.push(p);
    else {
      if (cur.length > 1) out.push(cur);
      cur = [];
    }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
// Ihopsättning: delbanor som möts slås ihop till längre linjer.
function joinLines(lines) {
  const ls = lines.map((l) => [...l]);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.8;
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < ls.length; i++) {
      for (let j = 0; j < ls.length; j++) {
        if (i === j) continue;
        const a = ls[i];
        const b = ls[j];
        if (near(a[a.length - 1], b[0])) ls[i] = [...a, ...b.slice(1)];
        else if (near(a[a.length - 1], b[b.length - 1])) ls[i] = [...a, ...[...b].reverse().slice(1)];
        else if (near(a[0], b[b.length - 1])) ls[i] = [...b, ...a.slice(1)];
        else continue;
        ls.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return ls.sort((a, b) => b.length - a.length);
}

const lineLen = (l) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0);

const rivers = RIVERS.map((r) => {
  const proj = r.id === 'Yukonfloden' ? alaska : lower48;
  let lines = r.f.flatMap((f) => rings(f.geometry, proj, r.id === 'Yukonfloden' ? BOX.alaska : null));
  lines = joinLines(lines).flatMap(clipToUS).map((l) => simplifyLine(l, 0.5)).filter((l) => lineLen(l) > 6);
  lines = joinLines(lines);
  // Etiketten vid mitten av den längsta delen, lite vid sidan av.
  const main = lines[0];
  const total = lineLen(main);
  let acc = 0;
  let mid = main[0];
  let dir = [1, 0];
  for (let i = 1; i < main.length; i++) {
    const d = Math.hypot(main[i][0] - main[i - 1][0], main[i][1] - main[i - 1][1]);
    if (acc + d >= total / 2) {
      mid = main[i];
      dir = [(main[i][0] - main[i - 1][0]) / d, (main[i][1] - main[i - 1][1]) / d];
      break;
    }
    acc += d;
  }
  const off = 14;
  const anchor = [mid[0] - dir[1] * off, mid[1] + dir[0] * off];
  return { id: r.id, lat: r.at[0], lines, mouth: r.mouth, through: r.through.map((x) => NAMES_SV[x] ?? x), anchor };
});
// Numrerade från norr till söder efter var de rinner ut.
[...rivers].sort((a, b) => b.lat - a.lat).forEach((r, i) => (r.num = i + 1));

// ---------- Sjöarna ----------

const lakesNE = ne('ne_10m_lakes').features;
const LAKES = [
  { id: 'Övre sjön', ne: 'Lake Superior', in: ['Minnesota', 'Wisconsin', 'Michigan'] },
  { id: 'Michigansjön', ne: 'Lake Michigan', in: ['Michigan', 'Wisconsin', 'Illinois', 'Indiana'] },
  { id: 'Huronsjön', ne: 'Lake Huron', in: ['Michigan'] },
  { id: 'Eriesjön', ne: 'Lake Erie', in: ['Michigan', 'Ohio', 'Pennsylvania', 'New York'] },
  { id: 'Ontariosjön', ne: 'Lake Ontario', in: ['New York'] },
  { id: 'Champlainsjön', ne: 'Lake Champlain', in: ['New York', 'Vermont'] },
  { id: 'Stora Saltsjön', ne: 'Great Salt Lake', in: ['Utah'] },
  { id: 'Okeechobeesjön', ne: 'Lake Okeechobee', in: ['Florida'] },
];
const lakes = LAKES.map((l) => {
  const f = lakesNE.find((x) => x.properties.name === l.ne);
  let rs = rings(f.geometry, lower48).filter((r) => r.length > 3 && ringArea(r) > 3);
  rs = rs.map((r) => {
    const s = simplifyLine([...r, r[0]], 0.35).slice(0, -1);
    s.closed = true;
    return s;
  });
  const c = poleOf(rs);
  return { id: l.id, rings: rs, in: l.in, anchor: c, lat: d3.geoCentroid(f)[1] };
});
[...lakes].sort((a, b) => b.lat - a.lat).forEach((l, i) => (l.num = i + 1));

// ---------- Bakgrunden: Kanada och Mexiko ----------

const countries = ne('ne_50m_admin_0_countries').features.filter((f) => ['Canada', 'Mexico', 'Russia', 'Cuba', 'Bahamas'].includes(f.properties.ADMIN));
const MAIN_CLIP = [[-0.455 * K, -0.238 * K], [0.455 * K, 0.238 * K]];
const fixClosed = (rs) => rs.map((r) => Object.assign(r, { closed: true }));
const around = countries.flatMap((f) => fixClosed(rings(f.geometry, lower48, MAIN_CLIP)));
const aroundAK = countries.filter((f) => f.properties.ADMIN !== 'Mexico').flatMap((f) => fixClosed(rings(f.geometry, alaska, BOX.alaska)));
const simplifyRing = (r, tol) => {
  const s = simplifyLine([...r, r[0]], tol).slice(0, -1);
  s.closed = true;
  return s;
};
const keepBig = (rs) => rs.map((r) => simplifyRing(r, 1.2)).filter((r) => r.length > 3 && ringArea(r) > 40);
const rect = ([[x0, y0], [x1, y1]]) => Object.assign([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true });
const backdrop = [
  { kind: 'land', d: encode(keepBig(around)) },
  { kind: 'sea', d: encode([rect(BOX.alaska), rect(BOX.hawaii)]) },
  { kind: 'land', d: encode(keepBig(aroundAK)) },
  { kind: 'frame', d: encode([rect(BOX.alaska), rect(BOX.hawaii)]) },
];


// ---------- Städerna ----------
// l är hur känd staden är (1 störst, 3 minst), in delstaten och lake sjön den ligger vid.
const CITIES = [
  ['New York City', 1, 40.71, -74.01, 'New York'],
  ['Buffalo', 2, 42.886, -78.878, 'New York'],
  ['Rochester', 3, 43.157, -77.615, 'New York', 'Ontariosjön'],
  ['Albany', 3, 42.65, -73.75, 'New York'],
  ['Boston', 1, 42.36, -71.06, 'Massachusetts'],
  ['Philadelphia', 1, 39.95, -75.17, 'Pennsylvania'],
  ['Pittsburgh', 2, 40.44, -80.0, 'Pennsylvania'],
  ['Erie', 3, 42.13, -80.09, 'Pennsylvania', 'Eriesjön'],
  ['Hartford', 3, 41.76, -72.68, 'Connecticut'],
  ['Providence', 2, 41.82, -71.41, 'Rhode Island'],
  ['Burlington', 3, 44.48, -73.21, 'Vermont', 'Champlainsjön'],
  ['Bangor', 3, 44.8, -68.77, 'Maine'],
  ['Manchester', 3, 42.99, -71.46, 'New Hampshire'],
  ['Newark', 3, 40.735, -74.17, 'New Jersey'],
  ['Atlantic City', 3, 39.36, -74.42, 'New Jersey'],
  ['Chicago', 1, 41.88, -87.63, 'Illinois', 'Michigansjön'],
  ['Detroit', 1, 42.33, -83.05, 'Michigan'],
  ['Marquette', 3, 46.54, -87.4, 'Michigan', 'Övre sjön'],
  ['Milwaukee', 2, 43.04, -87.91, 'Wisconsin', 'Michigansjön'],
  ['Green Bay', 3, 44.51, -88.01, 'Wisconsin', 'Michigansjön'],
  ['Minneapolis', 1, 44.98, -93.27, 'Minnesota'],
  ['Duluth', 3, 46.79, -92.1, 'Minnesota', 'Övre sjön'],
  ['Cleveland', 2, 41.5, -81.69, 'Ohio', 'Eriesjön'],
  ['Columbus', 3, 39.96, -83.0, 'Ohio'],
  ['Cincinnati', 3, 39.1, -84.51, 'Ohio'],
  ['Toledo', 3, 41.65, -83.54, 'Ohio', 'Eriesjön'],
  ['Indianapolis', 2, 39.77, -86.16, 'Indiana'],
  ['St. Louis', 1, 38.63, -90.2, 'Missouri'],
  ['Kansas City', 2, 39.1, -94.58, 'Missouri'],
  ['Omaha', 3, 41.26, -95.94, 'Nebraska'],
  ['Des Moines', 3, 41.59, -93.62, 'Iowa'],
  ['Wichita', 3, 37.69, -97.34, 'Kansas'],
  ['Fargo', 3, 46.88, -96.79, 'North Dakota'],
  ['Sioux Falls', 3, 43.55, -96.73, 'South Dakota'],
  ['Baltimore', 2, 39.29, -76.61, 'Maryland'],
  ['Wilmington', 3, 39.74, -75.55, 'Delaware'],
  ['Richmond', 3, 37.54, -77.44, 'Virginia'],
  ['Virginia Beach', 3, 36.85, -75.98, 'Virginia'],
  ['Huntington', 3, 38.42, -82.45, 'West Virginia'],
  ['Charlotte', 2, 35.23, -80.84, 'North Carolina'],
  ['Raleigh', 3, 35.78, -78.64, 'North Carolina'],
  ['Charleston', 3, 32.78, -79.93, 'South Carolina'],
  ['Atlanta', 1, 33.75, -84.39, 'Georgia'],
  ['Savannah', 3, 32.08, -81.09, 'Georgia'],
  ['Miami', 1, 25.76, -80.19, 'Florida'],
  ['Orlando', 1, 28.54, -81.38, 'Florida'],
  ['Tampa', 2, 27.95, -82.46, 'Florida'],
  ['Jacksonville', 3, 30.33, -81.66, 'Florida'],
  ['Nashville', 1, 36.16, -86.78, 'Tennessee'],
  ['Memphis', 2, 35.15, -90.05, 'Tennessee'],
  ['Louisville', 2, 38.25, -85.76, 'Kentucky'],
  ['Birmingham', 3, 33.52, -86.8, 'Alabama'],
  ['New Orleans', 1, 29.95, -90.07, 'Louisiana'],
  ['Jackson', 3, 32.3, -90.18, 'Mississippi'],
  ['Little Rock', 3, 34.75, -92.29, 'Arkansas'],
  ['Oklahoma City', 2, 35.47, -97.52, 'Oklahoma'],
  ['Houston', 1, 29.76, -95.37, 'Texas'],
  ['Dallas', 1, 32.78, -96.8, 'Texas'],
  ['San Antonio', 2, 29.42, -98.49, 'Texas'],
  ['Austin', 2, 30.27, -97.74, 'Texas'],
  ['El Paso', 3, 31.76, -106.49, 'Texas'],
  ['Los Angeles', 1, 34.05, -118.24, 'California'],
  ['San Francisco', 1, 37.77, -122.42, 'California'],
  ['San Diego', 2, 32.72, -117.16, 'California'],
  ['Sacramento', 3, 38.58, -121.49, 'California'],
  ['Seattle', 1, 47.61, -122.33, 'Washington'],
  ['Spokane', 3, 47.66, -117.43, 'Washington'],
  ['Portland', 2, 45.52, -122.68, 'Oregon'],
  ['Las Vegas', 1, 36.17, -115.14, 'Nevada'],
  ['Reno', 3, 39.53, -119.81, 'Nevada'],
  ['Phoenix', 1, 33.45, -112.07, 'Arizona'],
  ['Tucson', 3, 32.22, -110.97, 'Arizona'],
  ['Salt Lake City', 2, 40.76, -111.89, 'Utah', 'Stora Saltsjön'],
  ['Denver', 1, 39.74, -104.99, 'Colorado'],
  ['Albuquerque', 3, 35.08, -106.65, 'New Mexico'],
  ['Boise', 3, 43.62, -116.2, 'Idaho'],
  ['Billings', 3, 45.78, -108.5, 'Montana'],
  ['Cheyenne', 3, 41.14, -104.82, 'Wyoming'],
  ['Anchorage', 2, 61.22, -149.9, 'Alaska'],
  ['Juneau', 3, 58.3, -134.42, 'Alaska'],
  ['Honolulu', 1, 21.31, -157.86, 'Hawaii'],
].map(([id, l, lat, lon, state, lake]) => {
  const p = projFor(state)([lon, lat]);
  return { id, l, at: pt(p), in: [NAMES_SV[state] ?? state], ...(lake ? { lake } : {}) };
});

// ---------- Ut ----------

const outStates = states
  .sort((a, b) => a.id.localeCompare(b.id, 'sv'))
  .map((s) => {
    const center = poleOf(s.rings);
    const off = LABEL_AT[s.name];
    const label = off ? [center[0] + off[0], center[1] + off[1]] : center;
    return {
      id: s.id,
      part: s.part,
      d: encode(s.rings),
      label: pt(label),
      center: pt(center),
      color: colors.get(s.id),
      neighbors: s.neighbors.sort((a, b) => a.localeCompare(b, 'sv')),
      ...(s.name === 'Alaska' || s.name === 'Hawaii' ? { inset: true } : {}),
      ...(s.name === 'Hawaii' ? { island: true } : {}),
    };
  });

const out = {
  view,
  states: outStates,
  rivers: rivers.map((r) => ({ id: r.id, num: r.num, d: encode(r.lines), anchor: pt(r.anchor), through: r.through, mouth: r.mouth })),
  lakes: lakes.map((l) => ({ id: l.id, num: l.num, d: encode(l.rings), anchor: pt(l.anchor), in: l.in })),
  cities: CITIES,
  backdrop,
  attribution: 'Kartdata: US Census Bureau och Natural Earth',
};
process.stdout.write(JSON.stringify(out));
