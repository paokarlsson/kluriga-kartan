// Närbilden i facit: det som är litet på kartan ska synas och inte täckas av sitt namn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGeo, closeUp } from '../js/klur-map.js';
import { buildWorld, makePuzzle } from '../js/klur-puzzles.js';
import { verdictHtml } from '../js/klur-view.js';
import { buildDeck, makeQuestion } from '../js/kort.js';
import { COUNTRIES } from '../js/lander.js';

const FILES = { se: 'sverige', us: 'usa', it: 'italien' };
const geos = Object.fromEntries(
  COUNTRIES.map((c) => [c.id, buildGeo(JSON.parse(readFileSync(new URL(`../data/${FILES[c.id]}.json`, import.meta.url))), c)]),
);
const near = (a, b) => Math.abs(a - b) < 1e-6;

for (const [land, geo] of Object.entries(geos)) {
  test(`små saker zoomas in i facit och täcks inte av namnet (${land})`, () => {
    const world = buildWorld(geo);
    let zoomed = 0;
    for (const card of buildDeck(world).filter((c) => c.kind === 'peka' || c.kind === 'namn')) {
      const q = makeQuestion(world, card, () => 0.5);
      const before = q.reveal?.map ?? q.shown;
      const full = before.crop ?? geo.view;
      const { map, from } = closeUp(geo, before, card.item);
      if (!from) continue;
      zoomed++;
      const [x, y, w, h] = map.crop;
      const [x0, y0, x1, y1] = geo.byId.get(card.item).box;
      assert.ok(x0 >= x && y0 >= y && x1 <= x + w && y1 <= y + h, `${card.id} syns inte helt`);
      assert.ok(x >= full[0] - 1e-6 && y >= full[1] - 1e-6 && x + w <= full[0] + full[2] + 1e-6 && y + h <= full[1] + full[3] + 1e-6, `${card.id} hamnar utanför`);
      assert.ok(near(w / h, full[2] / full[3]), `${card.id} ändrar proportioner`);
      assert.ok(w < full[2], card.id);
      const ly = map.labels[0].at[1];
      const half = map.fontSize / 2;
      assert.ok(ly + half <= y0 || ly - half >= y1, `${card.id} täcks av namnet`);
      assert.ok(ly - half >= y && ly + half <= y + h, `${card.id}: namnet hamnar utanför`);
    }
    assert.ok(zoomed > 0);
  });
}

test('även den minsta sjön blir synlig i facit, men frågan zoomar högst fyra gånger', () => {
  for (const geo of Object.values(geos)) {
    const world = buildWorld(geo);
    for (const card of buildDeck(world).filter((c) => c.kind === 'namn' && c.topic !== 'landskap')) {
      const q = makeQuestion(world, card, () => 0.5);
      const [x0, y0, x1, y1] = geo.byId.get(card.item).box;
      const facit = closeUp(geo, q.shown, card.item).map.crop;
      assert.ok(Math.max((x1 - x0) / facit[2], (y1 - y0) / facit[3]) >= 0.18 - 1e-6, card.id);
      const ask = closeUp(geo, q.show, card.item, [], { asking: true }).map.crop;
      assert.ok(ask[2] >= q.show.crop[2] / 4 - 1e-6, card.id);
    }
  }
});

test('stora landskap zoomas inte', () => {
  const map = { labels: [] };
  assert.equal(closeUp(geos.us, map, 'Texas').map, map);
  assert.equal(closeUp(geos.us, map, 'Texas').from, null);
});

test('felsvaret kommer med i närbilden om det ligger nära', () => {
  const geo = geos.us;
  const holds = ([x, y, w, h], id) => {
    const [x0, y0, x1, y1] = geo.byId.get(id).box;
    return x0 >= x && y0 >= y && x1 <= x + w && y1 <= y + h;
  };
  const map = { labels: [] };
  assert.ok(holds(closeUp(geo, map, 'Massachusetts', ['New Jersey']).map.crop, 'New Jersey'));
  assert.ok(closeUp(geo, map, 'Massachusetts', ['Arkansas']).from);
  // Hemlig omröstning: allas svar ska synas, så då zoomas inget bort.
  const all = closeUp(geo, map, 'Massachusetts', ['Arkansas'], { keepAll: true });
  assert.equal(all.from, null);
  assert.deepEqual(all.map.crop, geo.view);
});

test('facit zoomar inte in på ett av flera rätta svar', () => {
  const geo = geos.us;
  const world = buildWorld(geo);
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    const p = makePuzzle(world, 'landsdelar', 1 + (i % 5), Math.random, new Set());
    if (!p.answer.accept) continue;
    seen++;
    assert.ok(!verdictHtml(geo, p, { right: false, verdict: 'Fel!', given: 'Texas' }).includes('data-from'), p.ask);
  }
  assert.ok(seen > 0);
});
