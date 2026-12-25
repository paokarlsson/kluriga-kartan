// USA-versionen: kartan, städerna och att varje sort ger uppgifter med exakt
// ett rätt svar som stämmer med kartdatan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGeo, hitTest, inRings, distToRings, insideCrop, mapSvg, areaOf } from '../js/klur-map.js';
import { buildWorld, makePuzzle, isRight, lettersOf, hiddenSpan, TYPE_IDS } from '../js/klur-puzzles.js';
import { buildDeck, makeQuestion, topicsFor } from '../js/kort.js';
import { USA, REGIONER, INLAND_USA, GATOR_USA, ORDMATTE_USA, GOMDA_USA } from '../js/usa-data.js';
import { COUNTRIES, countryById } from '../js/lander.js';

const data = JSON.parse(readFileSync(new URL('../data/usa.json', import.meta.url)));
const geo = buildGeo(data, USA);
const world = buildWorld(geo);
const names = world.names;
const PART = Object.fromEntries(Object.entries(REGIONER).map(([k, v]) => [v, k]));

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

test('USA har 50 delstater i fyra regioner, 12 floder och 8 sjöar', () => {
  assert.equal(geo.landskap.length, 50);
  assert.equal(geo.rivers.length, 12);
  assert.equal(geo.lakes.length, 8);
  assert.equal(new Set(names).size, 70);
  const count = (p) => geo.landskap.filter((l) => l.part === p).length;
  assert.deepEqual(USA.parts.map(count), [9, 12, 16, 13]);
  assert.deepEqual(geo.landskap.filter((l) => l.inset).map((l) => l.id).sort(), ['Alaska', 'Hawaii']);
  assert.equal(world.info.get('Hawaii').island, true);
  assert.equal(world.info.get('Alaska').island, false);
});

test('ett tryck mitt i en delstat träffar just den delstaten', () => {
  for (const l of geo.landskap) assert.equal(hitTest(geo, l.center, 'landskap', 5)?.id, l.id, l.id);
  for (const s of geo.lakes) assert.equal(hitTest(geo, s.anchor, 'lake', 10)?.id, s.id, s.id);
  for (const r of geo.rivers) {
    const mid = r.rings[0][Math.floor(r.rings[0].length / 2)];
    assert.equal(hitTest(geo, mid, 'river', 10)?.id, r.id, r.id);
  }
});

test('grannar är ömsesidiga, och grannstater har olika färg', () => {
  for (const l of geo.landskap) {
    for (const n of l.neighbors) {
      assert.ok(geo.byId.get(n).neighbors.includes(l.id), `${l.id} – ${n}`);
      assert.notEqual(geo.byId.get(n).color, l.color, `${l.id} – ${n}`);
    }
  }
  assert.deepEqual(geo.byId.get('Tennessee').neighbors.length, 8);
  assert.deepEqual(geo.byId.get('Maine').neighbors, ['New Hampshire']);
  for (const id of INLAND_USA) assert.equal(geo.byId.get(id)?.kind, 'landskap', id);
  assert.equal(INLAND_USA.length, 27);
});

test('floder och sjöar hör till delstater som finns, och de Stora sjöarna är störst', () => {
  for (const r of geo.rivers) for (const id of r.through) assert.equal(geo.byId.get(id)?.kind, 'landskap', `${r.id}: ${id}`);
  for (const s of geo.lakes) for (const id of s.in) assert.equal(geo.byId.get(id)?.kind, 'landskap', `${s.id}: ${id}`);
  const area = (id) => areaOf(geo.byId.get(id).rings);
  assert.ok(area('Övre sjön') > area('Michigansjön') && area('Michigansjön') > area('Eriesjön') && area('Eriesjön') > area('Stora Saltsjön'));
});

test('kartan ritar grannländerna och rutorna runt Alaska och Hawaii', () => {
  const svg = mapSvg(geo, {});
  assert.equal((svg.match(/class="ls /g) ?? []).length, 50);
  assert.match(svg, /class="bd land"/);
  assert.match(svg, /class="bd frame"/);
});

// ---------- Städerna ----------

test('städerna ligger i sin delstat på kartan och vid sin sjö', () => {
  const cities = geo.cities;
  assert.equal(new Set(cities.map((c) => c.id)).size, cities.length);
  for (const c of cities) {
    assert.ok(!names.includes(c.id) && [1, 2, 3].includes(c.l), c.id);
    const hit = geo.landskap.filter((l) => inRings(c.at, l.rings)).map((l) => l.id);
    assert.ok(hit.length <= 1 && hit.every((id) => c.in.includes(id)), `${c.id} ligger i ${hit}`);
    for (const id of c.in) assert.ok(hit.includes(id) || distToRings(c.at, geo.byId.get(id).rings) < 3, `${c.id} – ${id}`);
    const km = (lake) => (inRings(c.at, geo.byId.get(lake).rings) ? 0 : distToRings(c.at, geo.byId.get(lake).rings));
    // Salt Lake City ligger ett par mil från stranden.
    if (c.lake) assert.ok(km(c.lake) < 7, `${c.id} – ${c.lake}: ${km(c.lake)}`);
    for (const s of geo.lakes) if (s.id !== c.lake) assert.ok(!c.lake || km(s.id) > 15, `${c.id} – ${s.id}`);
  }
  for (const l of geo.landskap) assert.ok(cities.some((c) => c.in.includes(l.id)), l.id);
  assert.ok(cities.filter((c) => c.l === 1).length >= 20);
});

// ---------- Alla sorter ----------

test('varje sort ger uppgifter med exakt ett rätt svar på alla nivåer', () => {
  for (const type of TYPE_IDS) {
    for (const p of many(type)) {
      const where = `${type} nivå ${p.level}: ${p.ask}`;
      const a = p.answer;
      assert.ok(p.ask && p.explain && p.solution, where);
      assert.ok(!/undefined|NaN|null/.test(p.ask + p.explain + p.solution), where);
      // Inga svenska ord för kartans saker i USA.
      assert.ok(!/(^|[^a-zåäö])(landskap|älv|landsdel|Götaland|Norrland)/i.test(p.ask + ' ' + p.explain), `${where} / ${p.explain}`);
      if (a.kind === 'choice') {
        const n = 4;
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
  for (const g of GOMDA_USA) {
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
  for (const e of ORDMATTE_USA) {
    assert.ok(names.includes(e.a), e.a);
    assert.equal(e.p.map((x) => (Array.isArray(x) ? x[1] : x)).join(''), lettersOf(e.a), e.a);
    assert.ok(e.p.some(Array.isArray), `${e.a} saknar ledtråd`);
  }
});

test('gåtorna om USA har ett rätt svar och tre olika fel svar', () => {
  for (const g of GATOR_USA) {
    assert.equal(g.w.length, 3, g.q);
    assert.equal(new Set([g.a, ...g.w]).size, 4, g.q);
    assert.ok(g.l >= 1 && g.l <= 5 && g.e, g.q);
    assert.ok(!/landskap i Sverige|Vänern|Skåne/.test(g.q), g.q);
  }
  for (let l = 1; l <= 5; l++) assert.ok(GATOR_USA.some((g) => g.l === l), `nivå ${l}`);
});

// ---------- Udda fågeln och Detektiven ----------

function matches(clue) {
  const L = geo.landskap;
  const len = (l) => lettersOf(l.id).length;
  const rules = [
    [/^Jag ligger i (.+)\.$/, (m) => (l) => PART[m[1]] === l.part],
    [/^Jag är en ö\.$/, () => (l) => l.id === 'Hawaii'],
    [/^Jag gränsar till (.+)\.$/, (m) => (l) => l.neighbors.includes(m[1])],
    [/^Jag gränsar inte till någon annan delstat\.$/, () => (l) => l.neighbors.length === 0],
    [/^Jag gränsar inte till (.+)\.$/, (m) => (l) => !l.neighbors.includes(m[1])],
    [/^Jag har (\d+) grannstater\.$/, (m) => (l) => l.neighbors.length === Number(m[1])],
    [/^Jag har ingen kust mot havet\.$/, () => (l) => INLAND_USA.includes(l.id)],
    [/^Jag har kust mot havet\.$/, () => (l) => !INLAND_USA.includes(l.id)],
    [/^Mitt namn har två ord\.$/, () => (l) => l.id.includes(' ')],
    [/^Mitt namn är ett enda ord\.$/, () => (l) => !l.id.includes(' ')],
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

test('detektiven: ledtrådarna pekar ut en enda delstat', () => {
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
      const inland = INLAND_USA.includes(p.solution);
      assert.ok(rest.every((x) => INLAND_USA.includes(x) !== inland), p.explain);
    }
    if (/Stora sjöarna/.test(p.explain)) assert.ok(!['Övre sjön', 'Michigansjön', 'Huronsjön', 'Eriesjön', 'Ontariosjön'].includes(p.solution));
    if (/rinner ut i havet/.test(p.ask)) {
      const sea = (id) => USA.udda.sea.test(geo.byId.get(id).mouth);
      assert.ok(rest.every(sea) && !sea(p.solution), p.solution);
    }
  }
});

// ---------- Regioner och städer ----------

test('regioner: frågorna stämmer med kartan', () => {
  let m;
  for (const p of many('landsdelar', 1000)) {
    const where = `nivå ${p.level}: ${p.ask} → ${p.solution}`;
    if (p.answer.kind === 'choice' && p.answer.options.includes('Mellanvästern')) assert.deepEqual(p.answer.options, Object.values(REGIONER), where);
    if ((m = p.ask.match(/^Hur många delstater har (.+)\?$/))) {
      assert.equal(p.solution, String(geo.landskap.filter((l) => l.part === PART[m[1]]).length), where);
    } else if ((m = p.ask.match(/^Vilken är (.+):?s (\S+) delstat\?$/))) {
      assert.ok(!['Alaska', 'Hawaii'].includes(p.solution), where);
    } else if ((m = p.ask.match(/^I vilken region ligger (.+)\?$/)) && geo.byId.get(m[1])?.kind === 'landskap') {
      assert.equal(REGIONER[geo.byId.get(m[1]).part], p.solution, where);
    }
  }
});

test('städer: frågorna stämmer med kartan', () => {
  const cityOf = (id) => geo.cities.find((c) => c.id === id);
  let m;
  for (const p of many('orter', 1000)) {
    const where = `nivå ${p.level}: ${p.ask} → ${p.solution}`;
    if ((m = p.ask.match(/^I vilken delstat ligger (.+?)\?/))) assert.deepEqual(cityOf(m[1]).in, [p.solution], where);
    else if ((m = p.ask.match(/^Vilken av städerna ligger längst (norrut|söderut)\?$/))) {
      for (const o of [p.solution, ...others(p)]) assert.ok(!['Alaska', 'Hawaii'].includes(cityOf(o).in[0]), where);
    } else if ((m = p.ask.match(/^Vilken stad ligger (?:i|på) (.+)\?$/))) {
      assert.deepEqual(cityOf(p.solution).in, [m[1]], where);
    }
  }
});

// ---------- Pluggkort och länderna ----------

test('pluggkorten om USA: alla kort ger en fråga med rätt svar bland alternativen', () => {
  const deck = buildDeck(world);
  assert.equal(deck.filter((c) => c.topic === 'landskap').length, 100);
  assert.deepEqual(topicsFor(USA).map((t) => t.title), ['Delstater', 'Regioner', 'Sjöar', 'Floder', 'Städer']);
  for (const t of topicsFor(USA)) assert.ok(deck.some((c) => c.topic === t.id), t.id);
  assert.ok(!deck.some((c) => c.topic === 'fakta'));
  const rng = seeded(3);
  for (const card of deck) {
    const q = makeQuestion(world, card, rng);
    assert.ok(q.ask && q.solution && q.explain, card.id);
    assert.ok(!/landskap|älv|landsdel/i.test(q.ask), `${card.id}: ${q.ask}`);
    if (q.answer.kind === 'choice') {
      assert.equal(q.answer.options[q.answer.correct], q.solution, card.id);
      assert.equal(new Set(q.answer.options).size, q.answer.options.length, card.id);
    } else assert.ok(insideCrop(geo.byId.get(q.answer.target), q.answer.map.crop ?? geo.view, 0.05), card.id);
  }
});

test('stadskorten: rätt stad vid pricken och rätt delstat', () => {
  const deck = buildDeck(world).filter((c) => c.topic === 'stader');
  const cities = world.cities.filter((c) => c.l <= 2);
  assert.equal(deck.filter((c) => c.kind === 'prick').length, cities.length);
  // Delstaten hörs på namnet i de här fyra, så de har bara pricken.
  const noLand = cities.filter((c) => !deck.some((d) => d.id === `stad:${c.id}`)).map((c) => c.id);
  assert.deepEqual(noLand.sort(), ['Indianapolis', 'Kansas City', 'New York City', 'Oklahoma City']);
  const rng = seeded(4);
  for (let round = 0; round < 20; round++) {
    for (const card of deck) {
      const city = world.cities.find((c) => c.id === card.item);
      const q = makeQuestion(world, card, rng);
      const map = q.show ?? q.answer.map;
      const [x, y, w, h] = map.crop;
      assert.ok(city.at[0] > x && city.at[0] < x + w && city.at[1] > y && city.at[1] < y + h, card.id);
      if (card.kind === 'prick') {
        assert.deepEqual(map.pin, city.at);
        assert.equal(q.solution, city.id);
        assert.equal(q.answer.options.length, 4, card.id);
      } else {
        assert.equal(q.solution, city.in[0]);
        assert.ok(isRight(q, city.in[0]));
        assert.ok(!map.pin && !map.labels, 'frågan avslöjar inte svaret');
      }
    }
  }
});

test('enklare regionkort: gränser och regioner', () => {
  const deck = buildDeck(world);
  const ask = (id) => makeQuestion(world, deck.find((c) => c.id === id));
  const q = ask('grans:S-W');
  assert.equal(q.ask, 'Peka ut en delstat på gränsen mellan Södra USA och Västra USA.');
  assert.deepEqual([...q.answer.accept].sort(), ['Colorado', 'New Mexico', 'Oklahoma', 'Texas']);
  assert.ok(isRight(q, 'Texas') && isRight(q, 'New Mexico') && !isRight(q, 'Arizona'));
  assert.equal(deck.filter((c) => c.kind === 'grans').length, 5); // Nordöstra och Västra USA möts inte
  const west = ask('omrade:W');
  assert.equal(west.ask, 'Var ligger Västra USA? Tryck på en delstat där.');
  for (const l of geo.landskap) assert.equal(isRight(west, l.id), l.part === 'W', l.id);
  assert.ok(!west.answer.only); // Alaska och Hawaii hör till Västra USA och går att trycka på
});

test('frågorna om regioner använder bara regionerna, inga väderstreck', () => {
  for (const c of buildDeck(world).filter((x) => x.topic === 'landsdelar')) {
    assert.ok(!/nordvästra|sydvästra|sydöstra/i.test(makeQuestion(world, c).ask), c.id);
  }
});

test('länderna har egna nycklar och flaggor', () => {
  assert.deepEqual(COUNTRIES.map((c) => c.id), ['se', 'us', 'it']);
  assert.equal(new Set(COUNTRIES.map((c) => c.store)).size, 3);
  assert.equal(new Set(COUNTRIES.map((c) => c.data)).size, 3);
  assert.equal(countryById('xx').id, 'se');
});
