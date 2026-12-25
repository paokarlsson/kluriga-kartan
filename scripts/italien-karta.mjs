// Bygger data/italien.json, kartan till Italienversionen av Kluriga kartan.
//
// Källor: regionerna (sammanslagna av provinserna), floderna, sjöarna och
// grannländerna från Natural Earth.
//
// Kör i en mapp där d3-geo, topojson-client, topojson-server och
// topojson-simplify är installerade, med Natural Earths GeoJSON-filer i ne/:
//   ne_10m_admin_1_states_provinces, ne_10m_admin_0_countries,
//   ne_10m_rivers_lake_centerlines, ne_10m_rivers_europe,
//   ne_10m_lakes, ne_10m_lakes_europe
//   node italien-karta.mjs > italien.json
//
// Projektionen är konisk och ytriktig, centrerad på Italien. En kartenhet är
// ungefär en kilometer, som i Sverigekartan.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { rings, ringArea, inRings, distRings, simplifyLine, encoder, poleOf, colorize, joinLines, lineLen, simplifyRing, rect } from './karta-verktyg.mjs';

const require = createRequire(process.cwd() + '/');
const d3 = require('d3-geo');
const topo = require('topojson-client');
const topoServer = require('topojson-server');
const simp = require('topojson-simplify');

const proj = d3.geoConicEqualArea().rotate([-12.5, 0]).center([0, 41.9]).parallels([38, 46]).scale(6371).translate([0, 0]);
const ne = (f) => JSON.parse(fs.readFileSync(`ne/${f}.geojson`));

// ---------- Regionerna ----------

// Natural Earths regionnamn → svenska namn och landsdel (Istats fem: NW, NE, C, S, I).
const REGIONS = {
  "Valle d'Aosta": ['Aostadalen', 'NW'],
  Piemonte: ['Piemonte', 'NW'],
  Lombardia: ['Lombardiet', 'NW'],
  'Trentino-Alto Adige': ['Trentino-Sydtyrolen', 'NE'],
  Veneto: ['Venetien', 'NE'],
  'Friuli-Venezia Giulia': ['Friuli-Venezia Giulia', 'NE'],
  Liguria: ['Ligurien', 'NW'],
  'Emilia-Romagna': ['Emilia-Romagna', 'NE'],
  Toscana: ['Toscana', 'C'],
  Umbria: ['Umbrien', 'C'],
  Marche: ['Marche', 'C'],
  Lazio: ['Lazio', 'C'],
  Abruzzo: ['Abruzzo', 'S'],
  Molise: ['Molise', 'S'],
  Campania: ['Kampanien', 'S'],
  Apulia: ['Apulien', 'S'],
  Basilicata: ['Basilicata', 'S'],
  Calabria: ['Kalabrien', 'S'],
  Sicily: ['Sicilien', 'I'],
  Sardegna: ['Sardinien', 'I'],
};

const provinces = ne('ne_10m_admin_1_states_provinces').features.filter((f) => f.properties.adm0_a3 === 'ITA');
const topology = topoServer.topology({ p: { type: 'FeatureCollection', features: provinces } }, 1e6);
const simple = simp.simplify(simp.presimplify(topology, simp.sphericalTriangleArea), 1.5e-8);
const geoms = simple.objects.p.geometries;
const regionOf = (i) => REGIONS[geoms[i].properties.region][0];
const nb = topo.neighbors(geoms);

const regions = Object.values(REGIONS).map(([id, part]) => {
  const idx = geoms.map((_, i) => i).filter((i) => regionOf(i) === id);
  const geom = topo.merge(simple, idx.map((i) => geoms[i]));
  let rs = rings(geom, proj).filter((r) => r.length > 3);
  // Öar under 100 km² tas bort. Elba blir kvar.
  rs = rs.filter((r) => ringArea(r) >= 100);
  const neighbors = [...new Set(idx.flatMap((i) => nb[i]).map(regionOf))].filter((x) => x !== id);
  return { id, part, rings: rs, neighbors };
});
const colors = colorize(regions);

// Regioner där namnet hamnar bättre en bit från mittpunkten.
const LABEL_AT = {};

// ---------- Utsträckning och förskjutning ----------

const allPts = regions.flatMap((s) => s.rings.flat());
const minX = Math.min(...allPts.map((p) => p[0]));
const minY = Math.min(...allPts.map((p) => p[1]));
const maxX = Math.max(...allPts.map((p) => p[0]));
const maxY = Math.max(...allPts.map((p) => p[1]));
const PAD = 30;
const { encode, pt } = encoder(PAD - minX, PAD - minY);
const view = [0, 0, Math.ceil(maxX - minX + 2 * PAD), Math.ceil(maxY - minY + 2 * PAD)];

// ---------- Floderna ----------

const riversNE = [...ne('ne_10m_rivers_lake_centerlines').features, ...ne('ne_10m_rivers_europe').features].filter((f) => f.geometry);
const box = (f) => {
  const cs = f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
  const xs = cs.map((c) => c[0]);
  const ys = cs.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const inItaly = (b) => b[0] > 6.5 && b[2] < 18.6 && b[1] > 36.5 && b[3] < 47.2;
const pickRiver = (name) => riversNE.filter((f) => f.properties.name === name && inItaly(box(f)));

// at: mynningen (lat, lon), för numreringen från norr till söder.
const RIVERS = [
  { id: 'Po', ne: 'Po', mouth: 'Adriatiska havet', through: ['Piemonte', 'Lombardiet', 'Emilia-Romagna', 'Venetien'], at: [44.95, 12.5] },
  { id: 'Adige', ne: 'Adige', mouth: 'Adriatiska havet', through: ['Trentino-Sydtyrolen', 'Venetien'], at: [45.15, 12.32] },
  { id: 'Piave', ne: 'Piave', mouth: 'Adriatiska havet vid Jesolo', through: ['Venetien'], at: [45.52, 12.73] },
  { id: 'Ticino', ne: 'Ticino', mouth: 'Po vid Pavia', through: ['Piemonte', 'Lombardiet'], at: [45.14, 9.2] },
  { id: 'Adda', ne: 'Adda', mouth: 'Po vid Cremona', through: ['Lombardiet'], at: [45.13, 9.88] },
  { id: 'Tanaro', ne: 'Tanaro', mouth: 'Po', through: ['Piemonte'], at: [45.0, 8.75] },
  { id: 'Reno', ne: 'Reno', mouth: 'Adriatiska havet', through: ['Toscana', 'Emilia-Romagna'], at: [44.6, 12.28] },
  { id: 'Arno', ne: 'Arno', mouth: 'Liguriska havet vid Pisa', through: ['Toscana'], at: [43.68, 10.28] },
  { id: 'Tibern', ne: 'Tevere', mouth: 'Tyrrenska havet vid Ostia', through: ['Toscana', 'Umbrien', 'Lazio'], at: [41.74, 12.23] },
  { id: 'Ofanto', ne: 'Ofanto', mouth: 'Adriatiska havet vid Barletta', through: ['Kampanien', 'Basilicata', 'Apulien'], at: [41.36, 16.2] },
  { id: 'Volturno', ne: 'Volturno', mouth: 'Tyrrenska havet', through: ['Molise', 'Kampanien'], at: [41.02, 13.93] },
  { id: 'Simeto', ne: 'Simeto', mouth: 'Joniska havet vid Catania', through: ['Sicilien'], at: [37.4, 15.09] },
];

// Bara de delar som ligger i Italien (eller precis på gränsen) ritas.
const allRings = regions.flatMap((s) => s.rings);
const onLand = (p) => inRings(p, allRings) || distRings(p, allRings) < 3;
function clipToLand(line) {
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

const rivers = RIVERS.map((r) => {
  const fs_ = pickRiver(r.ne);
  if (!fs_.length) throw new Error('saknar floden ' + r.ne);
  let lines = fs_.flatMap((f) => rings(f.geometry, proj));
  lines = joinLines(lines).flatMap(clipToLand).map((l) => simplifyLine(l, 0.6)).filter((l) => lineLen(l) > 8);
  lines = joinLines(lines);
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
  return { id: r.id, lat: r.at[0], lines, mouth: r.mouth, through: r.through, anchor };
});
[...rivers].sort((a, b) => b.lat - a.lat).forEach((r, i) => (r.num = i + 1));

// ---------- Sjöarna ----------

// Natural Earth har fel namn på två av sjöarna i 10m-filen: "Lago di Como"
// väster om 9° är Lago Maggiore, och "Lago di Bracciano" vid 42,6° är Bolsenasjön.
// Därför väljs sjöarna efter läge.
const lakesNE = [...ne('ne_10m_lakes').features, ...ne('ne_10m_lakes_europe').features];
const lakeAt = (lon, lat) => {
  const hit = lakesNE.filter((f) => {
    const [x, y] = d3.geoCentroid(f);
    return Math.abs(x - lon) < 0.12 && Math.abs(y - lat) < 0.12;
  });
  if (!hit.length) throw new Error(`ingen sjö vid ${lon},${lat}`);
  return hit[hit.length - 1];
};
const LAKES = [
  { id: 'Lago Maggiore', at: [8.65, 45.97], in: ['Piemonte', 'Lombardiet'] },
  { id: 'Comosjön', at: [9.26, 46.0], in: ['Lombardiet'] },
  { id: 'Iseosjön', at: [10.06, 45.73], in: ['Lombardiet'] },
  { id: 'Gardasjön', at: [10.67, 45.61], in: ['Lombardiet', 'Venetien', 'Trentino-Sydtyrolen'] },
  { id: 'Trasimenosjön', at: [12.11, 43.15], in: ['Umbrien'] },
  { id: 'Bolsenasjön', at: [11.94, 42.6], in: ['Lazio'] },
  { id: 'Braccianosjön', at: [12.23, 42.13], in: ['Lazio'] },
];
const lakes = LAKES.map((l) => {
  const f = lakeAt(...l.at);
  let rs = rings(f.geometry, proj).filter((r) => r.length > 3 && ringArea(r) > 3);
  rs = rs.map((r) => simplifyRing(r, 0.25));
  return { id: l.id, rings: rs, in: l.in, anchor: poleOf(rs), lat: l.at[1] };
});
[...lakes].sort((a, b) => b.lat - a.lat).forEach((l, i) => (l.num = i + 1));

// ---------- Bakgrunden: grannländerna ----------

const AROUND = ['France', 'Switzerland', 'Austria', 'Slovenia', 'Croatia', 'Bosnia and Herzegovina', 'Montenegro', 'Albania', 'Greece', 'Tunisia', 'Algeria', 'Malta', 'San Marino', 'Vatican', 'Monaco', 'Germany', 'Liechtenstein', 'Hungary', 'Serbia', 'North Macedonia', 'Kosovo'];
const countries = ne('ne_10m_admin_0_countries').features.filter((f) => AROUND.includes(f.properties.ADMIN));
const [vx0, vy0, vw, vh] = view;
const CLIP = [[minX - PAD, minY - PAD], [minX - PAD + vw, minY - PAD + vh]];
const around = countries.flatMap((f) => rings(f.geometry, proj.clipExtent(CLIP)).map((r) => Object.assign(r, { closed: true })));
proj.clipExtent(null);
// Små länder (San Marino, Vatikanstaten) får vara kvar, så att de inte blir hål.
const backdrop = [{ kind: 'land', d: encode(around.map((r) => simplifyRing(r, 2)).filter((r) => r.length > 2 && ringArea(r) > 0.3)) }];

// ---------- Städerna ----------
// l är hur känd staden är (1 mest, 3 minst), in regionen och lake sjön den ligger vid.
const CITIES = [
  ['Rom', 1, 41.9, 12.5, 'Lazio'],
  ['Milano', 1, 45.46, 9.19, 'Lombardiet'],
  ['Neapel', 1, 40.85, 14.27, 'Kampanien'],
  ['Turin', 1, 45.07, 7.69, 'Piemonte'],
  // Venedig ligger ute i lagunen. Pricken sitter vid stranden, i Mestre.
  ['Venedig', 1, 45.47, 12.25, 'Venetien'],
  ['Florens', 1, 43.77, 11.26, 'Toscana'],
  ['Palermo', 1, 38.12, 13.36, 'Sicilien'],
  ['Genua', 1, 44.41, 8.93, 'Ligurien'],
  ['Bologna', 1, 44.49, 11.34, 'Emilia-Romagna'],
  ['Pisa', 1, 43.72, 10.4, 'Toscana'],
  ['Bari', 2, 41.12, 16.87, 'Apulien'],
  ['Catania', 2, 37.5, 15.09, 'Sicilien'],
  ['Verona', 2, 45.44, 10.99, 'Venetien'],
  ['Cagliari', 2, 39.22, 9.12, 'Sardinien'],
  ['Trieste', 2, 45.65, 13.78, 'Friuli-Venezia Giulia'],
  ['Padua', 2, 45.41, 11.88, 'Venetien'],
  ['Siena', 2, 43.32, 11.33, 'Toscana'],
  ['Messina', 2, 38.19, 15.55, 'Sicilien'],
  ['Parma', 2, 44.8, 10.33, 'Emilia-Romagna'],
  ['Rimini', 2, 44.06, 12.57, 'Emilia-Romagna'],
  ['Como', 2, 45.81, 9.09, 'Lombardiet', 'Comosjön'],
  ['Bergamo', 2, 45.7, 9.67, 'Lombardiet'],
  ['Perugia', 2, 43.11, 12.39, 'Umbrien'],
  ['Ancona', 2, 43.62, 13.52, 'Marche'],
  ['Salerno', 2, 40.68, 14.77, 'Kampanien'],
  ['Reggio Calabria', 2, 38.11, 15.65, 'Kalabrien'],
  ['Syrakusa', 2, 37.08, 15.29, 'Sicilien'],
  ['Bolzano', 2, 46.5, 11.35, 'Trentino-Sydtyrolen'],
  ['Trento', 3, 46.07, 11.12, 'Trentino-Sydtyrolen'],
  ['Aosta', 3, 45.74, 7.32, 'Aostadalen'],
  ['Brescia', 3, 45.54, 10.22, 'Lombardiet'],
  ['Pavia', 3, 45.19, 9.16, 'Lombardiet'],
  ['Mantua', 3, 45.16, 10.79, 'Lombardiet'],
  ['Lecco', 3, 45.85, 9.39, 'Lombardiet', 'Comosjön'],
  ['Modena', 3, 44.65, 10.93, 'Emilia-Romagna'],
  ['Ravenna', 3, 44.42, 12.2, 'Emilia-Romagna'],
  ['Ferrara', 3, 44.84, 11.62, 'Emilia-Romagna'],
  ['Udine', 3, 46.06, 13.24, 'Friuli-Venezia Giulia'],
  ['Vicenza', 3, 45.55, 11.55, 'Venetien'],
  ['Treviso', 3, 45.67, 12.24, 'Venetien'],
  ['La Spezia', 3, 44.1, 9.82, 'Ligurien'],
  ['Sanremo', 3, 43.82, 7.78, 'Ligurien'],
  ['Livorno', 3, 43.55, 10.31, 'Toscana'],
  ['Lucca', 3, 43.84, 10.5, 'Toscana'],
  ['Assisi', 3, 43.07, 12.62, 'Umbrien'],
  ['Pescara', 3, 42.46, 14.21, 'Abruzzo'],
  ['Campobasso', 3, 41.56, 14.66, 'Molise'],
  ['Foggia', 3, 41.46, 15.54, 'Apulien'],
  ['Lecce', 3, 40.35, 18.17, 'Apulien'],
  ['Brindisi', 3, 40.63, 17.94, 'Apulien'],
  ['Taranto', 3, 40.47, 17.24, 'Apulien'],
  ['Potenza', 3, 40.64, 15.8, 'Basilicata'],
  ['Matera', 3, 40.67, 16.6, 'Basilicata'],
  ['Cosenza', 3, 39.3, 16.25, 'Kalabrien'],
  ['Catanzaro', 3, 38.91, 16.59, 'Kalabrien'],
  ['Sorrento', 3, 40.63, 14.38, 'Kampanien'],
  ['Latina', 3, 41.47, 12.9, 'Lazio'],
  ['Viterbo', 3, 42.42, 12.11, 'Lazio'],
  ['Bolsena', 3, 42.645, 11.986, 'Lazio', 'Bolsenasjön'],
  ['Bracciano', 3, 42.102, 12.176, 'Lazio', 'Braccianosjön'],
  ['Castiglione del Lago', 3, 43.127, 12.05, 'Umbrien', 'Trasimenosjön'],
  ['Verbania', 3, 45.922, 8.552, 'Piemonte', 'Lago Maggiore'],
  ['Desenzano del Garda', 3, 45.47, 10.54, 'Lombardiet', 'Gardasjön'],
  ['Riva del Garda', 3, 45.885, 10.84, 'Trentino-Sydtyrolen', 'Gardasjön'],
  ['Sirmione', 3, 45.47, 10.607, 'Lombardiet', 'Gardasjön'],
  ['Malcesine', 3, 45.763, 10.81, 'Venetien', 'Gardasjön'],
  ['Bellagio', 3, 45.987, 9.261, 'Lombardiet', 'Comosjön'],
  ['Stresa', 3, 45.884, 8.533, 'Piemonte', 'Lago Maggiore'],
  ['Iseo', 3, 45.66, 10.05, 'Lombardiet', 'Iseosjön'],
  ['Agrigento', 3, 37.31, 13.58, 'Sicilien'],
  ['Trapani', 3, 38.02, 12.51, 'Sicilien'],
  ['Sassari', 3, 40.73, 8.56, 'Sardinien'],
  ['Olbia', 3, 40.92, 9.5, 'Sardinien'],
].map(([id, l, lat, lon, region, lake]) => ({ id, l, at: pt(proj([lon, lat])), in: [region], ...(lake ? { lake } : {}) }));

// ---------- Ut ----------

const out = {
  view,
  states: regions
    .sort((a, b) => a.id.localeCompare(b.id, 'sv'))
    .map((s) => {
      const center = poleOf(s.rings);
      const off = LABEL_AT[s.id];
      const label = off ? [center[0] + off[0], center[1] + off[1]] : center;
      return {
        id: s.id,
        part: s.part,
        d: encode(s.rings),
        label: pt(label),
        center: pt(center),
        color: colors.get(s.id),
        neighbors: s.neighbors.sort((a, b) => a.localeCompare(b, 'sv')),
      };
    }),
  rivers: rivers.map((r) => ({ id: r.id, num: r.num, d: encode(r.lines), anchor: pt(r.anchor), through: r.through, mouth: r.mouth })),
  lakes: lakes.map((l) => ({ id: l.id, num: l.num, d: encode(l.rings), anchor: pt(l.anchor), in: l.in })),
  cities: CITIES,
  backdrop,
  attribution: 'Kartdata: Natural Earth',
};
process.stdout.write(JSON.stringify(out));
