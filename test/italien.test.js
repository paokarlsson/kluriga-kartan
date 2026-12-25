// Italienversionen: kartan, städerna och att varje sort ger uppgifter med exakt
// ett rätt svar som stämmer med kartdatan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGeo, hitTest, inRings, distToRings, insideCrop, mapSvg, areaOf } from '../js/klur-map.js';
import { buildWorld, makePuzzle, isRight, lettersOf, hiddenSpan, TYPE_IDS } from '../js/klur-puzzles.js';
import { buildDeck, makeQuestion } from '../js/kort.js';
import { ITALIEN, LANDSDELAR_IT, INLAND_IT, GATOR_IT, ORDMATTE_IT, GOMDA_IT } from '../js/italien-data.js';

const data = JSON.parse(readFileSync(new URL('../data/italien.json', import.meta.url)));
const geo = buildGeo(data, ITALIEN);
const world = buildWorld(geo);
const names = world.names;
const PART = Object.fromEntries(Object.entries(LANDSDELAR_IT).map(([k, v]) => [v, k]));

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function* many(type, n = 400, seed = 11) {
  const rng = seeded(seed);
  const seen = new Set();
  for (let i = 0; i < n; i++) yield makePuzzle(world, type, 1 + (i % 5), rng, seen);
}

const others = (p) => p.answer.options.filter((o) => o !== p.solution);

// ---------- Kartan ----------

test('Italien har 20 regioner i fem landsdelar, 12 floder och 7 sjöar', () => {
  assert.equal(geo.landskap.length, 20);
  assert.equal(geo.rivers.length, 12);
  assert.equal(geo.lakes.length, 7);
  assert.equal(new Set(names).size, 39);
  const count = (p) => geo.landskap.filter((l) => l.part === p).length;
  assert.deepEqual(ITALIEN.parts.map(count), [4, 4, 4, 6, 2]);
  assert.deepEqual(geo.landskap.filter((l) => world.info.get(l.id).island).map((l) => l.id).sort(), ['Sardinien', 'Sicilien']);
  assert.ok(!geo.landskap.some((l) => l.inset));
});

test('ett tryck mitt i en region träffar just den regionen', () => {
  for (const l of geo.landskap) assert.equal(hitTest(geo, l.center, 'landskap', 5)?.id, l.id, l.id);
  for (const s of geo.lakes) assert.equal(hitTest(geo, s.anchor, 'lake', 5)?.id, s.id, s.id);
  for (const r of geo.rivers) {
    const mid = r.rings[0][Math.floor(r.rings[0].length / 2)];
    assert.equal(hitTest(geo, mid, 'river', 5)?.id, r.id, r.id);
  }
});

test('grannar är ömsesidiga, och grannregioner har olika färg', () => {
  for (const l of geo.landskap) {
    for (const n of l.neighbors) {
      assert.ok(geo.byId.get(n).neighbors.includes(l.id), `${l.id} – ${n}`);
      assert.notEqual(geo.byId.get(n).color, l.color, `${l.id} – ${n}`);
    }
  }
  const nb = (id) => geo.byId.get(id).neighbors;
  assert.deepEqual(nb('Lazio'), ['Abruzzo', 'Kampanien', 'Marche', 'Molise', 'Toscana', 'Umbrien']);
  assert.deepEqual(nb('Aostadalen'), ['Piemonte']);
  assert.deepEqual(nb('Friuli-Venezia Giulia'), ['Venetien']);
  assert.deepEqual(nb('Kalabrien'), ['Basilicata']);
  assert.deepEqual(nb('Sicilien'), []);
  for (const id of INLAND_IT) assert.equal(geo.byId.get(id)?.kind, 'landskap', id);
});

test('floder och sjöar hör till regioner som finns, och Gardasjön är störst', () => {
  for (const r of geo.rivers) for (const id of r.through) assert.equal(geo.byId.get(id)?.kind, 'landskap', `${r.id}: ${id}`);
  for (const s of geo.lakes) for (const id of s.in) assert.equal(geo.byId.get(id)?.kind, 'landskap', `${s.id}: ${id}`);
  const area = (id) => areaOf(geo.byId.get(id).rings);
  assert.ok(area('Gardasjön') > area('Lago Maggiore') && area('Lago Maggiore') > area('Comosjön') && area('Comosjön') > area('Trasimenosjön'));
  assert.ok(area('Iseosjön') > area('Braccianosjön'));
  // Po är längst: den har längst bana på kartan.
  const len = (id) => geo.byId.get(id).rings.reduce((s, l) => s + l.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), 0);
  for (const r of geo.rivers) if (r.id !== 'Po') assert.ok(len('Po') > len(r.id), r.id);
  // Vad kommer sen? räknar med att floderna och sjöarna står från norr till söder.
  const num = (id) => geo.byId.get(id).num;
  for (const list of [world.rivers, world.lakes]) assert.deepEqual(list.map(num), list.map((_, i) => i + 1));
  assert.equal(world.rivers[0], 'Piave');
  assert.equal(world.lakes[0], 'Comosjön');
});

test('kartan ritar grannländerna', () => {
  const svg = mapSvg(geo, {});
  assert.equal((svg.match(/class="ls /g) ?? []).length, 20);
  assert.match(svg, /class="bd land"/);
});

// ---------- Städerna ----------

test('städerna ligger i sin region på kartan och vid sin sjö', () => {
  const cities = geo.cities;
  assert.equal(new Set(cities.map((c) => c.id)).size, cities.length);
  for (const c of cities) {
    assert.ok(!names.includes(c.id) && [1, 2, 3].includes(c.l), c.id);
    const hit = geo.landskap.filter((l) => inRings(c.at, l.rings)).map((l) => l.id);
    assert.ok(hit.length <= 1 && hit.every((id) => c.in.includes(id)), `${c.id} ligger i ${hit}`);
    for (const id of c.in) assert.ok(hit.includes(id) || distToRings(c.at, geo.byId.get(id).rings) < 3, `${c.id} – ${id}`);
    const km = (lake) => (inRings(c.at, geo.byId.get(lake).rings) ? 0 : distToRings(c.at, geo.byId.get(lake).rings));
    if (c.lake) assert.ok(km(c.lake) < 3, `${c.id} – ${c.lake}: ${km(c.lake)}`);
    for (const s of geo.lakes) if (s.id !== c.lake) assert.ok(!c.lake || km(s.id) > 15, `${c.id} – ${s.id}`);
  }
  for (const l of geo.landskap) assert.ok(cities.some((c) => c.in.includes(l.id)), l.id);
  assert.ok(cities.filter((c) => c.l === 1).length >= 10);
});

// ---------- Alla sorter ----------

test('varje sort ger uppgifter med exakt ett rätt svar på alla nivåer', () => {
  for (const type of TYPE_IDS) {
    for (const p of many(type)) {
      const where = `${type} nivå ${p.level}: ${p.ask}`;
      const a = p.answer;
      assert.ok(p.ask && p.explain && p.solution, where);
      assert.ok(!/undefined|NaN|null/.test(p.ask + p.explain + p.solution), where);
      // Inga svenska eller amerikanska ord för kartans saker i Italien.
      assert.ok(!/(^|[^a-zåäö])(landskap|älv|delstat|Götaland|Norrland)/i.test(p.ask + ' ' + p.explain), `${where} / ${p.explain}`);
      if (a.kind === 'choice') {
        // Fem alternativ när svaret är en av de fem landsdelarna.
        const n = a.options.length;
        assert.ok(n === 4 || (n === 5 && Object.values(LANDSDELAR_IT).includes(p.solution)), `${where} ${a.options}`);
        assert.equal(a.options.length, n, where);
        assert.equal(new Set(a.options).size, n, `${where} ${a.options}`);
        assert.equal(a.options[a.correct], p.solution, where);
        assert.ok(isRight(p, a.correct) && !isRight(p, (a.correct + 1) % n), where);
      } else if (a.kind === 'tiles') {
        const need = lettersOf(p.solution);
        assert.equal(lettersOf(a.word), need, where);
        const pool = [...a.letters];
        for (const c of need) {
          assert.ok(pool.includes(c), `${where}: saknar ${c}`);
          pool.splice(pool.indexOf(c), 1);
        }
        assert.ok(need.length <= 10, `${where}: för långt ord för brickor`);
      } else if (a.kind === 'shapes') {
        assert.equal(new Set(a.options.map((o) => o.id)).size, 4, where);
        assert.equal(a.options[a.correct].id, p.solution, where);
      } else if (a.kind === 'map') {
        const target = geo.byId.get(a.target);
        assert.equal(target.kind, a.pick, where);
        if (a.map.crop) assert.ok(insideCrop(target, a.map.crop, 0.05), `${where}: utanför utsnittet`);
        assert.ok(isRight(p, a.target) && !isRight(p, 'Ingenstans'), where);
        assert.ok(p.reveal.map.classes[a.target], where);
        if (a.map.crop && a.pick !== 'landskap') {
          const visible = geo.items.filter((it) => it.kind === a.pick && insideCrop(it, a.map.crop, 0.02));
          assert.ok(visible.length >= 3, `${where}: för lite att välja på`);
        }
      } else {
        assert.equal(a.kind, 'mapset', where);
        assert.equal(new Set(a.targets).size, a.targets.length, where);
        for (const id of a.targets) assert.ok(insideCrop(geo.byId.get(id), a.map.crop, 0.05), `${where}: ${id} utanför`);
        assert.ok(isRight(p, [...a.targets].reverse()) && !isRight(p, a.targets.slice(1)), where);
      }
    }
  }
});

// ---------- Det handskrivna ----------

test('gömda namn: varje mening gömmer sitt namn och inget annat', () => {
  for (const g of GOMDA_IT) {
    const flat = lettersOf(g.s);
    assert.deepEqual(
      names.filter((n) => flat.includes(lettersOf(n))),
      [g.a],
      g.s,
    );
    const [i0, i1] = hiddenSpan(g.s, g.a);
    assert.equal(lettersOf(g.s.slice(i0, i1)), lettersOf(g.a), g.s);
    assert.ok(!g.s.toLocaleLowerCase('sv').split(/[^a-zåäö]+/).includes(g.a.toLocaleLowerCase('sv')), g.s);
  }
});

test('ordmatte: delarna blir tillsammans svaret', () => {
  for (const e of ORDMATTE_IT) {
    assert.ok(names.includes(e.a), e.a);
    assert.equal(e.p.map((x) => (Array.isArray(x) ? x[1] : x)).join(''), lettersOf(e.a), e.a);
    assert.ok(e.p.some(Array.isArray), `${e.a} saknar ledtråd`);
  }
});

test('gåtorna om Italien har ett rätt svar och tre olika fel svar', () => {
  for (const g of GATOR_IT) {
    assert.equal(g.w.length, 3, g.q);
    assert.equal(new Set([g.a, ...g.w]).size, 4, g.q);
    assert.ok(g.l >= 1 && g.l <= 5 && g.e, g.q);
    assert.ok(!/landskap i Sverige|Vänern|Skåne/.test(g.q), g.q);
  }
  for (let l = 1; l <= 5; l++) assert.ok(GATOR_IT.some((g) => g.l === l), `nivå ${l}`);
});

// ---------- Udda fågeln och Detektiven ----------

function matches(clue) {
  const L = geo.landskap;
  const len = (l) => lettersOf(l.id).length;
  const rules = [
    [/^Jag ligger (?:i|på) (.+)\.$/, (m) => (l) => PART[m[1]] === l.part],
    [/^Jag är en ö\.$/, () => (l) => l.neighbors.length === 0],
    [/^Jag gränsar till (.+)\.$/, (m) => (l) => l.neighbors.includes(m[1])],
    [/^Jag gränsar inte till någon annan region\.$/, () => (l) => l.neighbors.length === 0],
    [/^Jag gränsar inte till (.+)\.$/, (m) => (l) => !l.neighbors.includes(m[1])],
    [/^Jag har (\d+) grannregioner\.$/, (m) => (l) => l.neighbors.length === Number(m[1])],
    [/^Jag har ingen kust mot havet\.$/, () => (l) => INLAND_IT.includes(l.id)],
    [/^Jag har kust mot havet\.$/, () => (l) => !INLAND_IT.includes(l.id)],
    [/^Mitt namn slutar på -ien\.$/, () => (l) => l.id.endsWith('ien')],
    [/^Mitt namn slutar inte på -ien\.$/, () => (l) => !l.id.endsWith('ien')],
    [/^Mitt namn har (\d+) bokstäver\.$/, (m) => (l) => len(l) === Number(m[1])],
    [/^(.+) rinner genom mig\.$/, (m) => (l) => geo.byId.get(m[1]).through.includes(l.id)],
    [/^(?:En bit av sjön|Sjön) (.+) ligger hos mig\.$/, (m) => (l) => geo.byId.get(m[1]).in.includes(l.id)],
  ];
  for (const [re, make] of rules) {
    const m = clue.match(re);
    if (m) return L.filter(make(m)).map((l) => l.id);
  }
  throw new Error(`okänd ledtråd: ${clue}`);
}

test('detektiven: ledtrådarna pekar ut en enda region', () => {
  for (const p of many('detektiven', 600)) {
    const sets = p.show.clues.map(matches);
    const left = geo.landskap.map((l) => l.id).filter((id) => sets.every((s) => s.includes(id)));
    assert.deepEqual(left, [p.solution], p.show.clues.join(' '));
  }
});

test('udda fågeln: regeln i förklaringen stämmer med kartan', () => {
  for (const p of many('udda', 600)) {
    const rest = others(p);
    let m;
    if ((m = p.explain.match(/^(.+) ligger i (.+)\. De andra ligger i (.+)\.$/))) {
      assert.equal(geo.byId.get(p.solution).part, PART[m[2]], p.explain);
      assert.ok(rest.every((x) => geo.byId.get(x).part === PART[m[3]]), p.explain);
    }
    if (/kust mot havet/.test(p.explain)) {
      const inland = INLAND_IT.includes(p.solution);
      assert.ok(rest.every((x) => INLAND_IT.includes(x) !== inland), p.explain);
    }
    if (/vid Alperna/.test(p.explain)) assert.ok(['Trasimenosjön', 'Bolsenasjön', 'Braccianosjön'].includes(p.solution));
    if (/är en ö\./.test(p.explain)) assert.ok(rest.every((x) => x.endsWith('ien')) && geo.byId.get(p.solution).neighbors.length === 0, p.explain);
    if (/rinner ut i havet/.test(p.ask)) {
      const sea = (id) => ITALIEN.udda.sea.test(geo.byId.get(id).mouth);
      assert.ok(rest.every(sea) && !sea(p.solution), p.solution);
    }
  }
});

// ---------- Landsdelar och städer ----------

test('landsdelarna är Istats fem', () => {
  const of = Object.fromEntries(ITALIEN.parts.map((p) => [p, geo.landskap.filter((l) => l.part === p).map((l) => l.id).sort()]));
  assert.deepEqual(of, {
    NW: ['Aostadalen', 'Ligurien', 'Lombardiet', 'Piemonte'],
    NE: ['Emilia-Romagna', 'Friuli-Venezia Giulia', 'Trentino-Sydtyrolen', 'Venetien'],
    C: ['Lazio', 'Marche', 'Toscana', 'Umbrien'],
    S: ['Abruzzo', 'Apulien', 'Basilicata', 'Kalabrien', 'Kampanien', 'Molise'],
    I: ['Sardinien', 'Sicilien'],
  });
  for (const p of ITALIEN.parts) for (const k of ['partNames', 'partShort', 'partOf', 'partFill', 'zones']) assert.ok(ITALIEN[k][p], `${k}.${p}`);
  const grans = buildDeck(world).filter((c) => c.kind === 'grans').map((c) => c.item);
  assert.deepEqual(grans, ['NW-NE', 'NW-C', 'NE-C', 'C-S']); // Öarna gränsar inte till någon
});

test('det heter på Öarna, aldrig i Öarna', () => {
  for (const type of ['landsdelar', 'orter', 'detektiven', 'udda']) {
    for (const p of many(type, 1000)) assert.ok(!/\bi Öarna/.test(JSON.stringify([p.ask, p.explain, p.show])), `${p.ask} ${p.explain}`);
  }
  for (const card of buildDeck(world)) assert.ok(!/\bi Öarna/.test(makeQuestion(world, card).explain), card.id);
});

test('den färgade landsdelen har en färg', () => {
  const list = [...many('landsdelar', 600)].filter((p) => /är färgad på kartan/.test(p.ask));
  assert.ok(list.length > 0);
  for (const p of list) for (const f of Object.values(p.show.map.fills)) assert.match(f ?? '', /^#/, p.solution);
});

test('landsdelar: frågorna stämmer med kartan', () => {
  let m;
  for (const p of many('landsdelar', 1000)) {
    const where = `nivå ${p.level}: ${p.ask} → ${p.solution}`;
    if (p.answer.kind === 'choice' && p.answer.options.includes('Mellersta Italien')) assert.deepEqual([...p.answer.options].sort(), Object.values(LANDSDELAR_IT).sort(), where);
    if ((m = p.ask.match(/^Hur många regioner har (.+)\?$/))) {
      assert.equal(p.solution, String(geo.landskap.filter((l) => l.part === PART[m[1]]).length), where);
    } else if ((m = p.ask.match(/^I vilken landsdel ligger (.+)\?$/)) && geo.byId.get(m[1])?.kind === 'landskap') {
      assert.equal(LANDSDELAR_IT[geo.byId.get(m[1]).part], p.solution, where);
    }
  }
});

test('städer: frågorna stämmer med kartan', () => {
  const cityOf = (id) => geo.cities.find((c) => c.id === id);
  let m;
  for (const p of many('orter', 1000)) {
    const where = `nivå ${p.level}: ${p.ask} → ${p.solution}`;
    if ((m = p.ask.match(/^I vilken region ligger (.+?)\?/))) assert.deepEqual(cityOf(m[1]).in, [p.solution], where);
    else if ((m = p.ask.match(/^Vilken av städerna ligger längst (norrut|söderut)\?$/))) {
      const lat = (id) => -cityOf(id).at[1];
      const best = [p.solution, ...others(p)].sort((x, y) => lat(y) - lat(x));
      assert.equal(m[1] === 'norrut' ? best[0] : best.at(-1), p.solution, where);
    } else if ((m = p.ask.match(/^Vilken stad ligger (?:i|på) (.+)\?$/))) {
      assert.deepEqual(cityOf(p.solution).in, [m[1]], where);
    }
  }
});

// ---------- Pluggkort ----------

test('pluggkorten om Italien: alla kort ger en fråga med rätt svar bland alternativen', () => {
  const deck = buildDeck(world);
  assert.equal(deck.filter((c) => c.topic === 'landskap').length, 40);
  assert.equal(deck.filter((c) => c.kind === 'prick').length, world.cities.filter((c) => c.l <= 2).length);
  const rng = seeded(3);
  for (const card of deck) {
    const q = makeQuestion(world, card, rng);
    assert.ok(q.ask && q.solution && q.explain, card.id);
    assert.ok(!/landskap|älv|delstat/i.test(q.ask), `${card.id}: ${q.ask}`);
    if (q.answer.kind === 'choice') {
      assert.equal(q.answer.options[q.answer.correct], q.solution, card.id);
      assert.equal(new Set(q.answer.options).size, q.answer.options.length, card.id);
    } else assert.ok(insideCrop(geo.byId.get(q.answer.target), q.answer.map.crop ?? geo.view, 0.05), card.id);
  }
});
