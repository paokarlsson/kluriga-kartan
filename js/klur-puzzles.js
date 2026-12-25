// Kluringarna i Kluriga kartan. Varje sort har en generator som tar en nivå
// 1–5 och ger en färdig uppgift som ren data. Inget här rör DOM.
//
// En uppgift:
//   ask       frågan
//   show      det man tittar på: ord, text, delar, följd, skugga, karta …
//   answer    hur man svarar: choice, tiles, shapes, map eller mapset
//   solution  rätt svar som text
//   explain   förklaringen efteråt
//   reveal    extra att visa efteråt (karta, markerad mening …). shown byter
//             ut det man tittade på mot ett facit, till exempel kartan med namn.
import { randInt, pick, shuffle } from './random.js';
import { TYPES, SVERIGE } from './klur-data.js';
import { inRings, distToRings, insideCrop, partCrop, mainCrop, cropFor, areaOf } from './klur-map.js';

const VOWELS = 'AEIOUYÅÄÖ';

export const up = (s) => s.toLocaleUpperCase('sv');
export const lettersOf = (s) => up(s).replace(/[^A-ZÅÄÖ]/g, '');

const sv = (a, b) => a.localeCompare(b, 'sv');
// Orden för en sort i landet: Vilket landskap, Vilken delstat …
const W = (w, kind) => w.c.words[kind];
// i Götaland, i Västra USA, på Öarna
const inDel = (w, p) => w.c.partIn?.[p] ?? `i ${w.c.partNames[p]}`;
const low = (s) => s[0].toLocaleLowerCase('sv') + s.slice(1);
const cap = (s) => s[0].toLocaleUpperCase('sv') + s.slice(1);

// ---------- Världen: allt kluringarna behöver veta om kartan ----------

// c är landet (klur-data.js eller usa-data.js). Utan det gäller kartans eget land, annars Sverige.
export function buildWorld(geo, c = geo.country ?? SVERIGE) {
  const info = new Map();
  for (const it of geo.items) {
    const letters = lettersOf(it.id);
    const o = { id: it.id, kind: it.kind, letters, len: letters.length, first: letters[0] };
    if (it.kind === 'landskap') {
      o.part = it.part;
      o.zone = c.zones?.[it.part] ?? it.part;
      o.neighbors = it.neighbors;
      // Alaska har inga grannstater men är ingen ö. Hawaii är märkt som ö i datan.
      o.island = it.island ?? (it.neighbors.length === 0 && !it.inset);
      o.inset = !!it.inset;
      o.mark = c.mark.test(letters, it.id);
      o.inland = c.inland.includes(it.id);
    }
    info.set(it.id, o);
  }
  const ids = (list) => list.map((it) => it.id);
  const w = {
    c,
    geo,
    info,
    names: ids(geo.items),
    landskap: ids(geo.landskap),
    // Floderna och sjöarna i nummerordning, alltså från norr till söder.
    rivers: ids([...geo.rivers].sort((a, b) => a.num - b.num)),
    lakes: ids([...geo.lakes].sort((a, b) => a.num - b.num)),
  };
  // Vatten per landskap. "sure" är det som säkert stämmer (står i datan),
  // "maybe" är allt som över huvud taget nuddar landskapet på kartan.
  // Ledtrådar ges bara om det säkra, men uteslutning görs med det möjliga,
  // så att ingen annan lösning går att försvara.
  w.water = new Map(w.landskap.map((id) => [id, { sure: new Set(), maybe: new Set() }]));
  for (const it of [...geo.rivers, ...geo.lakes]) {
    for (const id of it.kind === 'river' ? it.through : it.in) w.water.get(id).sure.add(it.id);
    const pts = it.rings.flat();
    for (const l of geo.landskap) {
      const [x0, y0, x1, y1] = l.box;
      const hit = pts.some(([x, y]) => x >= x0 - 3 && x <= x1 + 3 && y >= y0 - 3 && y <= y1 + 3 && near(l, [x, y]));
      if (hit) w.water.get(l.id).maybe.add(it.id);
    }
    for (const id of it.kind === 'river' ? it.through : it.in) w.water.get(id).maybe.add(it.id);
  }
  // Landsdelarna: vilka landskap som hör dit, och vilka landsdelar ett vatten rör vid.
  w.parts = Object.fromEntries(c.parts.map((p) => [p, w.landskap.filter((id) => info.get(id).part === p)]));
  // Zonerna: kartutsnitten. En landsdel var, om landet inte slår ihop några (Italien).
  w.zones = {};
  for (const id of w.landskap) (w.zones[info.get(id).zone] ??= []).push(id);
  for (const it of [...geo.rivers, ...geo.lakes]) {
    const o = info.get(it.id);
    o.parts = [...new Set((it.kind === 'river' ? it.through : it.in).map((id) => info.get(id).part))];
    o.num = it.num;
    if (it.kind === 'lake') o.area = areaOf(it.rings);
    else Object.assign(o, mouthOf(it));
  }
  // Utsnitt där älvar och sjöar blir stora nog att se och trycka på. Ett
  // utsnitt med view gäller hela kartan, som för Yukonfloden i Alaskas ruta.
  w.regions = c.waterRegions.map((r) => (Array.isArray(r) ? { ids: r, crop: cropFor(geo, r) } : { ids: r.ids, crop: r.view ? geo.view : cropFor(geo, r.ids) }));
  for (const r of w.regions) for (const id of r.ids) info.get(id).region = r;
  // Orterna: landsdelen, och hur långt det är till varje sjö.
  w.cities = (c.cities ?? geo.cities).map((x) => ({
    ...x,
    part: info.get(x.in[0]).part,
    zone: info.get(x.in[0]).zone,
    inset: info.get(x.in[0]).inset,
    toLake: new Map(geo.lakes.map((s) => [s.id, inRings(x.at, s.rings) ? 0 : distToRings(x.at, s.rings)])),
  }));
  return w;
}

// Utsnittet över en zon, utan Alaska och Hawaii.
export const zoneCrop = (w, zone) => cropFor(w.geo, w.zones[zone].filter((id) => !w.info.get(id).inset));

// Utsnittet där man trycker på en sjö: landets val, annars sjöns eget utsnitt.
export function lakeTapCrop(w, id) {
  const spec = w.c.lakeTap?.(w, id);
  if (spec?.part) return partCrop(w.geo, spec.part);
  if (spec?.main) return mainCrop(w.geo);
  return w.info.get(id).region.crop;
}

// "Bottenviken vid Haparanda" → vattnet älven rinner ut i och orten där det sker.
// named: orten har fått namn efter älven, som Luleå efter Lule älv. Utan ort
// ("Kaliforniaviken") är det bara vattnet.
function mouthOf(river) {
  const m = river.mouth.match(/^(.+?) (vid|söder om) (.+)$/);
  if (!m) return { mouth: river.mouth, sea: river.mouth, town: null, named: false };
  const [, sea, at, town] = m;
  return { mouth: river.mouth, sea, town: at === 'vid' ? town : null, named: at === 'vid' && town.startsWith(river.id.slice(0, 3)) };
}

// Ligger punkten i landskapet, eller högst 3 km utanför?
function near(l, [x, y]) {
  if (inRings([x, y], l.rings)) return true;
  for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    if (inRings([x + dx, y + dy], l.rings)) return true;
  }
  return false;
}

// ---------- Hjälpare ----------

function choice(rng, correct, wrong) {
  const options = shuffle(rng, [correct, ...wrong]);
  return { kind: 'choice', options, correct: options.indexOf(correct) };
}

function tiles(rng, w, name, extra = 0) {
  const need = [...lettersOf(name)];
  const decoys = Array.from({ length: extra }, () => pick(rng, [...w.c.decoys]));
  let letters = shuffle(rng, [...need, ...decoys]);
  if (letters.join('').startsWith(need.join(''))) letters = letters.reverse();
  return { kind: 'tiles', word: up(name), letters };
}

const common = (a, b) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};
const rev = (s) => [...s].reverse().join('');

// Tre andra namn som liknar det rätta: samma sort, ungefär lika långa och
// gärna med samma början eller slut.
function lookalikes(rng, w, id, { n = 3, pool = w.names, not = [] } = {}) {
  const me = w.info.get(id);
  return pool
    .filter((x) => x !== id && !not.includes(x))
    .map((x) => {
      const o = w.info.get(x);
      let s = Math.abs(o.len - me.len) + rng() * 2;
      if (o.kind !== me.kind) s += 6;
      if (common(o.letters, me.letters) >= 4) s -= 5;
      if (common(rev(o.letters), rev(me.letters)) >= 4) s -= 2;
      if (o.first === me.first) s -= 1;
      return [s, x];
    })
    .sort((p, q) => p[0] - q[0])
    .slice(0, n)
    .map((p) => p[1]);
}

const maxLen = (w, n, pool = w.names) => pool.filter((x) => w.info.get(x).len <= n);

// Väljer ur en handskriven lista: helst rätt nivå (hellre lättare än svårare)
// och helst något som inte redan har visats.
function fromList(rng, list, level, seen, keyOf) {
  const cost = (e) => (e.l <= level ? level - e.l : e.l - level + 0.5) + (seen.has(keyOf(e)) ? 1.5 : 0);
  const best = Math.min(...list.map(cost));
  const e = pick(
    rng,
    list.filter((x) => cost(x) === best),
  );
  seen.add(keyOf(e));
  return e;
}

function numberOptions(rng, a, spread = [1, 2, 3, 4]) {
  const wrong = new Set();
  for (const d of shuffle(rng, spread.flatMap((x) => [x, -x]))) {
    if (a + d > 0 && wrong.size < 3) wrong.add(String(a + d));
  }
  return [...wrong];
}

// Svarsalternativ med tal, i storleksordning.
function numChoice(rng, a, spread) {
  const options = [String(a), ...numberOptions(rng, a, spread)].sort((p, q) => p - q);
  return { kind: 'choice', options, correct: options.indexOf(String(a)) };
}

// ---------- Ordlekar ----------

function baklanges(w, rng, level) {
  const spell = level >= 3;
  const id = pick(rng, maxLen(w, [0, 7, 9, 8, 9, 10][level]));
  const me = w.info.get(id);
  let text = rev(up(id));
  if (level >= 2) text = text.replace(/ /g, '');
  return {
    ask: spell ? `Vänd på ordet och stava ${W(w, me.kind).the} rätt.` : `${W(w, me.kind).which} står här baklänges?`,
    show: { kind: 'word', text },
    answer: spell ? tiles(rng, w, id, level >= 5 ? 2 : 0) : choice(rng, id, lookalikes(rng, w, id)),
    solution: id,
    explain: `${text} baklänges blir ${up(id)}.`,
  };
}

const skeleton = (s, gap) => [...up(s)].map((c) => (VOWELS.includes(c) ? gap : c)).join('');

function vokaltjuven(w, rng, level) {
  const gap = level === 3 || level === 5 ? '' : '_';
  const spell = level >= 4;
  const pool = maxLen(w, [0, 7, 13, 13, 9, 10][level]).filter((x) => {
    const sk = skeleton(x, gap);
    return /[A-ZÅÄÖ]/.test(sk) && w.names.every((y) => y === x || skeleton(y, gap) !== sk);
  });
  const id = pick(rng, pool);
  const me = w.info.get(id);
  const text = skeleton(id, gap);
  return {
    ask: spell ? `Vokaltjuven har varit framme. Stava hela ${W(w, me.kind).the}.` : `Vokalerna är stulna. ${W(w, me.kind).which} är det?`,
    show: { kind: 'word', text },
    answer: spell ? tiles(rng, w, id) : choice(rng, id, lookalikes(rng, w, id)),
    solution: id,
    explain: `${text} med vokalerna tillbaka blir ${up(id)}.`,
  };
}

function scramble(rng, s) {
  for (let i = 0; i < 20; i++) {
    const t = shuffle(rng, [...s]).join('');
    if (t !== s && common(t, s) < 3) return t;
  }
  return rev(s);
}

function soppa(w, rng, level) {
  const spell = level >= 3;
  const id = pick(rng, maxLen(w, [0, 6, 9, 7, 9, 10][level]));
  const me = w.info.get(id);
  const text = scramble(rng, me.letters);
  return {
    ask: spell ? `Lägg bokstäverna i rätt ordning. Det blir ${W(w, me.kind).a}.` : `Bokstäverna har hamnat huller om buller. ${W(w, me.kind).which} är det?`,
    show: spell ? null : { kind: 'word', text },
    answer: spell ? tiles(rng, w, id, level >= 5 ? 2 : 0) : choice(rng, id, lookalikes(rng, w, id)),
    solution: id,
    explain: spell ? `Det blev ${up(id)}.` : `${text} blir ${up(id)}.`,
  };
}

function flatan(w, rng, level) {
  const pool = maxLen(w, [0, 7, 7, 9, 8, 10][level]).filter((x) => !x.includes(' '));
  const a = pick(rng, pool);
  const la = w.info.get(a).letters;
  const b = pick(
    rng,
    pool.filter((x) => x !== a && Math.abs(w.info.get(x).len - la.length) <= 2),
  );
  const lb = w.info.get(b).letters;
  // Varje bokstav minns vilket namn den kom från.
  const out = [];
  let i = 0;
  let j = 0;
  while (i < la.length || j < lb.length) {
    let takeA;
    if (i >= la.length) takeA = false;
    else if (j >= lb.length) takeA = true;
    else if (level >= 4) takeA = rng() < (la.length - i) / (la.length - i + lb.length - j);
    else takeA = (i + j) % 2 === 0;
    out.push(takeA ? [la[i++], 0] : [lb[j++], 1]);
  }
  const text = out.map(([c, src]) => (level === 1 && src === 1 ? c.toLocaleLowerCase('sv') : c)).join('');
  const pair = (x, y) => [x, y].sort(sv).join(' + ');
  const a2 = lookalikes(rng, w, a, { n: 1, pool, not: [b] })[0];
  const b2 = lookalikes(rng, w, b, { n: 1, pool, not: [a, a2] })[0];
  return {
    ask:
      level === 1
        ? 'Två namn har flätats ihop, det ena med små bokstäver. Vilka två?'
        : level >= 4
          ? 'Två namn har flätats ihop huller om buller, men bokstäverna står i rätt ordning. Vilka två?'
          : 'Två namn har flätats ihop, varannan bokstav från varje. Vilka två?',
    show: { kind: 'word', text, mixed: true },
    answer: choice(rng, pair(a, b), [pair(a, b2), pair(a2, b), pair(a2, b2)]),
    solution: pair(a, b),
    explain: `${up(a)} och ${up(b)} gömde sig i ${up(text)}.`,
  };
}

// Var i meningen gömmer sig namnet? Ger [start, slut) i meningens tecken.
export function hiddenSpan(sentence, name) {
  const idx = [];
  let flat = '';
  [...sentence].forEach((c, i) => {
    const u = up(c);
    if (/[A-ZÅÄÖ]/.test(u)) {
      flat += u;
      idx.push(i);
    }
  });
  const at = flat.indexOf(lettersOf(name));
  if (at < 0) return null;
  return [idx[at], idx[at + lettersOf(name).length - 1] + 1];
}

function gomda(w, rng, level, seen) {
  const e = fromList(rng, w.c.gomda, level, seen, (x) => 'gomda:' + x.a);
  const me = w.info.get(e.a);
  return {
    ask: `${cap(W(w, me.kind).a)} gömmer sig i meningen. ${W(w, me.kind).it}?`,
    show: { kind: 'text', text: e.s },
    answer: choice(rng, e.a, lookalikes(rng, w, e.a)),
    solution: e.a,
    explain: 'Namnet smög sig över ordgränserna.',
    reveal: { sentence: e.s, mark: hiddenSpan(e.s, e.a) },
  };
}

function ordmatte(w, rng, level, seen) {
  const e = fromList(rng, w.c.ordmatte, level, seen, (x) => 'ordmatte:' + x.a);
  const me = w.info.get(e.a);
  const spell = level >= 4 && me.len <= 10;
  return {
    ask: spell ? 'Lös ledtrådarna, lägg ihop och stava svaret.' : 'Lös ledtrådarna och lägg ihop. Vad blir det?',
    show: { kind: 'parts', parts: e.p.map((p) => (Array.isArray(p) ? { clue: p[0] } : { text: p })) },
    answer: spell ? tiles(rng, w, e.a, 1) : choice(rng, e.a, lookalikes(rng, w, e.a)),
    solution: e.a,
    explain: `${e.p.map((p) => (Array.isArray(p) ? p[1] : p)).join(' + ')} = ${up(e.a)}`,
  };
}

function gator(w, rng, level, seen) {
  const e = fromList(rng, w.c.gator, level, seen, (x) => 'gator:' + x.q);
  return {
    ask: e.q,
    long: true,
    show: null,
    answer: choice(rng, e.a, e.w),
    solution: e.a,
    explain: e.e,
  };
}

// ---------- Mönster ----------

function sen(w, rng, level, seen) {
  const makers = [() => fromList(rng, w.c.monster, level, seen, (x) => 'sen:' + x.items.join(''))];
  let ask = 'Vad kommer sen?';
  if (level >= 2) {
    // Älvarna eller sjöarna i tur och ordning norrifrån.
    makers.push(() => {
      const river = rng() < 0.6;
      const list = river ? w.rivers : w.lakes;
      const i = randInt(rng, 0, list.length - 4);
      ask = `${cap(W(w, river ? 'river' : 'lake').manyThe)} står i ordning från norr till söder. Vilken kommer sen?`;
      const rest = list.filter((x, k) => k < i || k > i + 3);
      return {
        items: list.slice(i, i + 3),
        a: list[i + 3],
        w: shuffle(rng, rest).slice(0, 3),
        e: `${list.slice(i, i + 4).join(', ')}. Så ligger de från norr till söder.`,
      };
    });
  }
  if (level >= 3) {
    // Landskapen i bokstavsordning. Fel svar kommer tidigare i alfabetet.
    makers.push(() => {
      const list = [...w.landskap].sort(sv);
      const i = randInt(rng, 3, list.length - 4);
      return {
        items: list.slice(i, i + 3),
        a: list[i + 3],
        w: shuffle(rng, list.slice(0, i)).slice(0, 3),
        e: `${cap(W(w, 'landskap').manyThe)} står i bokstavsordning.`,
      };
    });
  }
  if (level >= 4) {
    // Namnen blir en bokstav längre för varje steg.
    makers.push(() => {
      const byLen = (n) => w.names.filter((x) => w.info.get(x).len === n);
      const n = randInt(rng, 5, 10);
      const items = [0, 1, 2].map((k) => pick(rng, byLen(n + k)));
      const wrong = w.names.filter((x) => !items.includes(x) && w.info.get(x).len !== n + 3 && Math.abs(w.info.get(x).len - n - 3) <= 2);
      // Alla längder finns inte i alla länder.
      if (!items.every(Boolean) || !byLen(n + 3).length || wrong.length < 3) return null;
      return {
        items,
        a: pick(rng, byLen(n + 3)),
        w: shuffle(rng, wrong).slice(0, 3),
        e: `Namnen blir en bokstav längre varje gång: ${n}, ${n + 1}, ${n + 2} och sedan ${n + 3} bokstäver.`,
      };
    });
  }
  let s = null;
  while (!s) s = pick(rng, makers)();
  return {
    ask,
    show: { kind: 'seq', items: s.items },
    answer: choice(rng, s.a, s.w),
    solution: s.a,
    explain: s.e,
  };
}

// ---------- Udda fågeln ----------

// Egenskaper som kan göra någon till udda fågel utan att det var meningen.
const FEATURES = [
  (o) => o.kind,
  (o) => o.part ?? '-',
  (o) => (o.kind === 'landskap' ? o.island : '-'),
  (o) => (o.kind === 'landskap' ? o.mark : '-'),
  (o) => o.first,
  (o) => o.len,
  (o, w) => w.c.riverMark.test(o.letters),
];

// Finns det en annan egenskap där tre är lika och en fjärde avviker?
function otherOdd(w, items, odd) {
  for (const f of FEATURES) {
    const vals = items.map((x) => f(w.info.get(x), w));
    for (const x of items) {
      if (x === odd) continue;
      const mine = f(w.info.get(x), w);
      const rest = vals.filter((v) => v !== mine);
      if (rest.length === 3 && rest.every((v) => v === rest[0])) return true;
    }
  }
  return false;
}

function udda(w, rng, level) {
  const U = w.c.udda;
  const N = w.c.partNames;
  const L = (f) => w.landskap.filter((x) => f(w.info.get(x)));
  const three = (list) => shuffle(rng, list).slice(0, 3);
  const rules = {
    kind: () => {
      const kinds = shuffle(rng, ['landskap', 'river', 'lake']);
      const pool = (k) => (k === 'landskap' ? w.landskap : k === 'river' ? w.rivers : w.lakes);
      const odd = pick(rng, pool(kinds[1]));
      return { rest: three(pool(kinds[0])), odd, e: `${odd} är ${W(w, kinds[1]).a}. De andra är ${W(w, kinds[0]).many}.` };
    },
    // Älvar och sjöar som låter likadant.
    water: () => {
      const river = rng() < 0.5;
      const rest = three(river ? U.water.rivers : U.water.lakes);
      const odd = pick(rng, river ? U.water.oddRivers : U.water.oddLakes);
      return { rest, odd, e: `${odd} är ${W(w, river ? 'lake' : 'river').a}. De andra är ${W(w, river ? 'river' : 'lake').many}.` };
    },
    part: () => {
      const p = pick(rng, w.c.parts.filter((x) => w.parts[x].length >= 3));
      const q = pick(rng, w.c.parts.filter((x) => x !== p));
      const odd = pick(rng, L((o) => o.part === q));
      return { rest: three(L((o) => o.part === p)), odd, e: `${odd} ligger ${inDel(w, q)}. De andra ligger ${inDel(w, p)}.` };
    },
    island: () => {
      const odd = pick(rng, L((o) => o.island));
      return { rest: three(L((o) => !o.island && U.islandRest(o))), odd, e: `${odd} är en ö. De andra sitter ihop med fastlandet.` };
    },
    // Något i namnet, som -land i Sverige och två ord i USA.
    mark: () => {
      const flip = rng() < 0.5;
      const odd = pick(rng, L((o) => o.mark === flip && !o.island));
      return {
        rest: three(L((o) => o.mark !== flip && !o.island)),
        odd,
        e: flip ? w.c.mark.oddYes(odd) : w.c.mark.oddNo(odd),
      };
    },
    first: () => {
      const letter = pick(rng, U.first);
      const odd = pick(rng, w.names.filter((x) => w.info.get(x).first !== letter));
      return { rest: three(w.names.filter((x) => w.info.get(x).first === letter)), odd, e: `${odd} börjar inte på ${letter}.` };
    },
    // Tre som hör ihop, som sjöarna i Lappland eller de Stora sjöarna.
    group: () => {
      const odd = pick(rng, U.group.odd);
      return { rest: three(U.group.rest), odd, e: U.group.e(odd) };
    },
    coast: () => {
      const inland = rng() < 0.5;
      const odd = pick(rng, L((o) => o.inland === inland && !o.island));
      return {
        rest: three(L((o) => o.inland !== inland && !o.island)),
        odd,
        e: inland ? `${odd} har ingen kust mot havet. Det har de andra.` : `${odd} har kust mot havet. Det har inte de andra.`,
      };
    },
    length: () => {
      const n = pick(rng, [7, 8]);
      const odd = pick(rng, w.names.filter((x) => Math.abs(w.info.get(x).len - n) === 1));
      return { rest: three(w.names.filter((x) => w.info.get(x).len === n)), odd, e: `${odd} har ${w.info.get(odd).len} bokstäver. De andra har ${n}.` };
    },
    // Här står regeln i frågan, annars blir det för svårt.
    border: () => {
      const hub = pick(rng, L((o) => o.neighbors.length >= 4));
      const nb = w.info.get(hub).neighbors;
      const near2 = w.landskap.filter((x) => x !== hub && !nb.includes(x) && w.info.get(x).neighbors.some((y) => nb.includes(y)));
      const odd = pick(rng, near2);
      return { rest: three(nb), odd, ask: `Tre av de här gränsar till ${hub}. ${W(w, 'landskap').it} gör det inte?`, open: true, e: `${odd} gränsar inte till ${hub}.` };
    },
    mouth: () => {
      const sea = w.geo.rivers.filter((r) => U.sea.test(r.mouth));
      const odd = pick(rng, w.geo.rivers.filter((r) => !sea.includes(r)));
      return {
        rest: three(sea.map((r) => r.id)),
        odd: odd.id,
        ask: `Tre av ${W(w, 'river').manyThe} rinner ut i havet. Vilken gör inte det?`,
        open: true,
        e: `${odd.id} rinner ut i ${odd.mouth.replace(' vid ', ', vid ')}.`,
      };
    },
  };
  const byLevel = U.levels[level];
  for (let tries = 0; tries < 200; tries++) {
    const name = pick(rng, byLevel);
    const r = rules[name]();
    const items = [...r.rest, r.odd];
    if (r.rest.length < 3 || !r.odd || new Set(items).size !== 4) continue;
    if (!r.open && name !== 'kind' && name !== 'water' && otherOdd(w, items, r.odd)) continue;
    return {
      ask: r.ask ?? 'Vilken hör inte hit?',
      show: null,
      answer: choice(rng, r.odd, r.rest),
      solution: r.odd,
      explain: r.e,
    };
  }
  throw new Error('udda: hittade ingen uppgift');
}

// ---------- Bokstavsjakten ----------

function rakna(w, rng, level) {
  const count = (s, c) => [...s].filter((x) => x === c).length;
  if (level === 4 && rng() < 0.6) {
    const id = pick(rng, w.names.filter((x) => w.info.get(x).len % 2 === 1 && w.info.get(x).len >= 7));
    const s = w.info.get(id).letters;
    const mid = (s.length - 1) / 2;
    const wrong = [...new Set([s[mid - 1], s[mid + 1], s[mid - 2], s[mid + 2], 'A', 'E', 'N'])].filter((c) => c !== s[mid]).slice(0, 3);
    return {
      ask: 'Vilken bokstav står precis i mitten?',
      show: { kind: 'words', words: [up(id)] },
      answer: choice(rng, s[mid], wrong),
      solution: s[mid],
      explain: `${s.slice(0, mid)} · ${s[mid]} · ${s.slice(mid + 1)}. Lika många bokstäver på var sida.`,
    };
  }
  if (level === 5 && rng() < 0.5) {
    const vowels = (x) => [...w.info.get(x).letters].filter((c) => VOWELS.includes(c)).length;
    for (let tries = 0; tries < 100; tries++) {
      const four = shuffle(rng, w.names.filter((x) => w.info.get(x).len >= 8 && w.info.get(x).len <= 11)).slice(0, 4);
      const sorted = [...four].sort((p, q) => vowels(q) - vowels(p));
      if (vowels(sorted[0]) === vowels(sorted[1])) continue;
      return {
        ask: 'Vilket namn har flest vokaler?',
        show: null,
        answer: choice(rng, sorted[0], sorted.slice(1)),
        solution: sorted[0],
        explain: `${sorted[0]} har ${vowels(sorted[0])} vokaler. Ingen annan har fler än ${vowels(sorted[1])}.`,
      };
    }
  }
  const n = [0, 1, 2, 3, 4, 5][level];
  for (let tries = 0; tries < 200; tries++) {
    const words = shuffle(rng, level === 1 ? w.names.filter((x) => w.info.get(x).len >= 7) : w.names).slice(0, n);
    const all = words.map((x) => w.info.get(x).letters).join('');
    const letter = pick(rng, [...new Set(all)]);
    const total = count(all, letter);
    if (total < Math.max(2, n)) continue;
    return {
      ask: `Hur många ${letter} hittar du?`,
      show: { kind: 'words', words: words.map(up) },
      answer: numChoice(rng, total, [1, 2, 3]),
      solution: String(total),
      explain:
        n === 1
          ? `${letter} finns ${total} gånger i ${words[0]}.`
          : `${letter} finns ${total} gånger: ${words.map((x) => `${count(w.info.get(x).letters, letter)} i ${x}`).join(', ')}.`,
    };
  }
  throw new Error('rakna: hittade ingen uppgift');
}

// ---------- Detektiven ----------

function detektiven(w, rng, level) {
  const all = w.landskap.map((x) => w.info.get(x));
  for (let tries = 0; tries < 300; tries++) {
    const me = pick(rng, all);
    const wet = w.water.get(me.id);
    const clues = [];
    const add = (rank, minLevel, text, test) => level >= minLevel && clues.push({ rank, text, test });
    add(0, 1, `Jag ligger ${inDel(w, me.part)}.`, (o) => o.part === me.part);
    if (me.island) add(1, 1, 'Jag är en ö.', (o) => o.island);
    for (const x of me.neighbors) add(3, 1, `Jag gränsar till ${x}.`, (o) => o.neighbors.includes(x));
    for (const x of wet.sure) {
      const it = w.geo.byId.get(x);
      const text = it.kind === 'river' ? `${x} rinner genom mig.` : it.in.length > 1 ? `En bit av sjön ${x} ligger hos mig.` : `Sjön ${x} ligger hos mig.`;
      add(3, 1, text, (o) => w.water.get(o.id).maybe.has(x));
    }
    add(1, 2, me.inland ? 'Jag har ingen kust mot havet.' : 'Jag har kust mot havet.', (o) => o.inland === me.inland);
    add(1, 2, me.mark ? w.c.mark.yes : w.c.mark.no, (o) => o.mark === me.mark);
    add(2, 3, `Mitt namn har ${me.len} bokstäver.`, (o) => o.len === me.len);
    const twoAway = w.landskap.filter((x) => x !== me.id && !me.neighbors.includes(x) && w.info.get(x).neighbors.some((y) => me.neighbors.includes(y)));
    for (const x of shuffle(rng, twoAway).slice(0, 2)) add(2, 3, `Jag gränsar inte till ${x}.`, (o) => !o.neighbors.includes(x));
    const n = me.neighbors.length;
    if (!me.island) add(2, 4, n ? `Jag har ${n} ${W(w, 'landskap').neighbors}.` : `Jag gränsar inte till någon annan ${W(w, 'landskap').one}.`, (o) => o.neighbors.length === n);

    // De svåra nivåerna får inga grannar eller vatten serverade.
    const pool = shuffle(rng, level >= 4 ? clues.filter((c) => c.rank < 3) : clues);
    let left = all;
    let chosen = [];
    for (const c of pool) {
      const next = left.filter(c.test);
      if (next.length === left.length) continue;
      chosen.push(c);
      left = next;
      if (left.length === 1 || chosen.length === 4) break;
    }
    if (left.length !== 1) continue;
    // Plocka bort ledtrådar som inte behövs.
    for (const c of [...chosen]) {
      const without = chosen.filter((x) => x !== c);
      if (without.length && all.filter((o) => without.every((x) => x.test(o))).length === 1) chosen = without;
    }
    if (chosen.length < 2) continue;
    chosen.sort((p, q) => p.rank - q.rank);
    const others = all
      .filter((o) => o !== me)
      .map((o) => [chosen.filter((c) => c.test(o)).length + rng(), o.id])
      .sort((p, q) => q[0] - p[0])
      .slice(0, 3)
      .map((p) => p[1]);
    // Små landskap (Rhode Island) går inte att träffa på hela kartan, då blir det alternativ.
    const onMap = level >= 4 && bigEnough(w, me.id);
    return {
      ask: onMap ? `${W(w, 'landskap').which} är jag? Tryck på mig.` : `${W(w, 'landskap').which} är jag?`,
      show: { kind: 'clues', clues: chosen.map((c) => c.text) },
      answer: onMap ? { kind: 'map', pick: 'landskap', target: me.id, map: { plain: true, rivers: false } } : choice(rng, me.id, others),
      solution: me.id,
      explain: `Bara ${me.id} stämmer med alla ledtrådar.`,
      reveal: onMap ? { map: { classes: { [me.id]: 'right' }, labels: [label(w, me.id)], rivers: false, fontSize: textSize(w.geo.view, 19) } } : undefined,
    };
  }
  throw new Error('detektiven: hittade ingen uppgift');
}

// ---------- Kartan ----------

// Stort nog att trycka på när hela kartan visas?
const bigEnough = (w, id) => {
  const [x0, y0, x1, y1] = w.geo.byId.get(id).box;
  return Math.max(x1 - x0, y1 - y0) >= Math.max(w.geo.view[2], w.geo.view[3]) * 0.035;
};

function label(w, id, text = id) {
  const it = w.geo.byId.get(id);
  if (it.kind !== 'landskap') return { id, text, at: it.anchor };
  const far = Math.hypot(it.label[0] - it.center[0], it.label[1] - it.center[1]) > 30;
  const inside = inRings(it.label, it.rings);
  return { id, text, at: it.label, from: far && !inside ? it.center : undefined };
}

// Textstorlek i kartenheter som blir ungefär px bildpunkter hög på en mobil,
// där kartan är runt 360 bildpunkter bred och högst 480 hög.
const textSize = ([, , w, h], px) => px / Math.min(360 / w, 480 / h);

function skuggan(w, rng, level) {
  const BIG_LAKES = w.c.bigLakes;
  const pool = level === 1 ? w.c.easyShapes : level >= 3 ? [...w.landskap, ...BIG_LAKES] : w.landskap;
  const id = pick(rng, pool);
  const me = w.info.get(id);
  const same = (me.kind === 'lake' ? BIG_LAKES : w.landskap.filter((x) => level === 1 || w.info.get(x).zone === me.zone)).filter((x) => x !== id);
  const wrong = shuffle(rng, same).slice(0, 3);
  const turn = () => ({ rot: pick(rng, [45, 90, 135, 180, 225, 270, 315]), flip: rng() < 0.5 });
  if (level === 5) {
    const options = shuffle(rng, [id, ...wrong]).map((x) => ({ id: x, ...turn() }));
    return {
      ask: `Skuggorna har snurrat runt. Vilken är ${id}?`,
      show: null,
      answer: { kind: 'shapes', options, correct: options.findIndex((o) => o.id === id) },
      solution: id,
      explain: `Så här ser ${id} ut på rätt håll.`,
      reveal: { shape: id },
    };
  }
  const rot = level >= 3 ? pick(rng, [90, 180, 270]) : 0;
  const flip = level >= 4;
  return {
    ask:
      level >= 4
        ? `Skuggan är både vriden och spegelvänd. ${W(w, me.kind).which} är det?`
        : level === 3
          ? `Skuggan har snurrat. ${W(w, me.kind).which} är det?`
          : `${W(w, me.kind).which} kastar den här skuggan?`,
    show: { kind: 'shape', id, rot, flip },
    answer: choice(rng, id, wrong),
    solution: id,
    explain: rot || flip ? `Så här ser ${id} ut på rätt håll.` : `Det var ${id}.`,
    reveal: rot || flip ? { shape: id } : undefined,
  };
}

function galna(w, rng, level) {
  const zone = pick(rng, Object.keys(w.zones));
  const crop = zoneCrop(w, zone);
  const inPart = { landskap: w.geo.landskap.filter((l) => w.info.get(l.id).zone === zone && !l.inset) };
  for (const kind of ['river', 'lake']) {
    inPart[kind] = w.geo.items.filter((it) => it.kind === kind && insideCrop(it, crop, 0.02));
  }
  let kind = pick(rng, [null, ['landskap'], ['landskap'], ['landskap', 'lake'], ['lake', 'river', 'landskap'], ['river', 'river', 'lake']][level]);
  // Med färre än tre sjöar eller älvar i bild finns inget att välja på.
  if (inPart[kind].length < 3) kind = 'landskap';
  const target = pick(rng, inPart[kind]).id;
  const rot = level === 3 ? 180 : level >= 4 ? pick(rng, level === 5 ? [90, 180, 270] : [90, 270]) : 0;
  const flip = level === 2 || level === 5;
  const how = [null, 'Hitta rätt på kartan.', 'Kartan är spegelvänd.', 'Kartan är upp och ner.', 'Kartan ligger på sidan.', 'Kartan är både vriden och spegelvänd.'][level];
  const map = { crop, rot, flip, plain: level >= 4 };
  return {
    ask: `${how} Tryck på ${target}.`,
    show: null,
    answer: { kind: 'map', pick: kind, target, map },
    solution: target,
    explain: rot || flip ? `Här ligger ${target} när kartan är på rätt håll.` : `Här ligger ${target}.`,
    reveal: { map: { crop, classes: { [target]: 'right' }, labels: [label(w, target)], fontSize: textSize(crop, 19) } },
  };
}

function felkartan(w, rng, level) {
  const zone = pick(rng, Object.keys(w.zones));
  const ids = w.zones[zone].filter((x) => !w.info.get(x).inset);
  const crop = zoneCrop(w, zone);
  const nb = (a, b) => w.info.get(a).neighbors.includes(b);
  let targets;
  for (let tries = 0; tries < 300 && !targets; tries++) {
    const t = shuffle(rng, ids).slice(0, level >= 4 ? 3 : 2);
    if (level === 1 && nb(t[0], t[1])) continue;
    if (level === 3 && !nb(t[0], t[1])) continue;
    if (level === 5 && !(nb(t[0], t[1]) && nb(t[1], t[2]))) continue;
    targets = t;
  }
  targets ??= ids.slice(0, level >= 4 ? 3 : 2);
  // Namnen flyttar ett steg runt bland de utvalda.
  const shown = Object.fromEntries(ids.map((x) => [x, x]));
  targets.forEach((x, i) => (shown[x] = targets[(i + 1) % targets.length]));
  const fills = Object.fromEntries(w.landskap.filter((x) => !ids.includes(x)).map((x) => [x, '#eeeeee']));
  const base = { crop, fills, rivers: false, lakes: false, fontSize: textSize(crop, 14) };
  return {
    ask: targets.length === 2 ? `Två namn har bytt plats. Tryck på båda ${W(w, 'landskap').manyThe}.` : `Tre namn har hamnat fel. Tryck på alla tre ${W(w, 'landskap').manyThe}.`,
    show: null,
    answer: { kind: 'mapset', pick: 'landskap', targets, only: ids, map: { ...base, labels: ids.map((x) => label(w, x, shown[x])) } },
    solution: targets.join(', '),
    explain: `${targets.join(targets.length === 2 ? ' och ' : ', ')} hade fått fel namn.`,
    reveal: { map: { ...base, classes: Object.fromEntries(targets.map((x) => [x, 'right'])), labels: ids.map((x) => label(w, x)) } },
  };
}

function zoomen(w, rng, level) {
  const id = pick(rng, level === 1 ? w.c.easyShapes.filter((x) => !w.info.get(x).island) : w.landskap);
  const it = w.geo.byId.get(id);
  const me = w.info.get(id);
  const big = Math.max(it.box[2] - it.box[0], it.box[3] - it.box[1]);
  const [cx, cy] = it.center;
  // Aldrig så nära att bara en enfärgad fläck syns: en bit gräns ska alltid med.
  const size = Math.max(70, big * [0, 1.5, 1.15, 0.85, 0.65, 0.5][level], distToRings(it.center, it.rings) * 2.8);
  const crop = [cx - size / 2, cy - size / 2, size, size];
  const rot = level >= 4 ? pick(rng, [90, 180, 270]) : 0;
  const wrong = [...shuffle(rng, me.neighbors), ...shuffle(rng, w.landskap.filter((x) => x !== id && !me.neighbors.includes(x) && w.info.get(x).zone === me.zone))].slice(0, 3);
  const wide = Math.min(900, Math.max(480, size * 1.9));
  return {
    ask: `Kartan är inzoomad${rot ? ' och vriden' : ''}. I ${low(W(w, 'landskap').which)} sitter pricken?`,
    show: { kind: 'map', map: { crop, rot, pin: it.center } },
    answer: choice(rng, id, wrong),
    solution: id,
    explain: `Pricken satt i ${id}.`,
    reveal: {
      zoom: true,
      map: { crop: [cx - wide / 2, cy - wide / 2, wide, wide], pin: it.center, classes: { [id]: 'right' }, labels: [{ id, text: id, at: [cx, cy - wide * 0.11] }], fontSize: wide * 0.075 },
      from: crop,
    },
  };
}

// ---------- Sjöar och älvar ----------

// Textstorlek för kartan man tittar på, som är en kvadrat på runt 280 bildpunkter.
const showSize = ([, , w, h], px) => (px * Math.max(w, h)) / 280;
// Kartan i facit är ungefär hälften så stor som den man trycker på.
const facitSize = (crop) => textSize(crop, 30);

const listing = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} och ${a[a.length - 1]}` : a[0]);

// De n i listan som ligger närmast i ordningen från norr till söder.
function nearest(w, id, pool, n = 3) {
  const gap = (x) => Math.abs(w.info.get(x).num - w.info.get(id).num);
  return pool
    .filter((x) => x !== id)
    .sort((p, q) => gap(p) - gap(q))
    .slice(0, n);
}

function vatten(w, rng, level) {
  const I = (id) => w.info.get(id);
  const item = (id) => w.geo.byId.get(id);
  const lakes = level === 1 ? w.c.bigLakes : w.lakes;
  const V = (kind) => W(w, kind);
  const unit = V('landskap');
  const pool = (kind) => (kind === 'lake' ? w.lakes : w.rivers);
  const wet = (land, id) => w.water.get(land).maybe.has(id);
  const riversIn = (land) => w.rivers.filter((x) => w.water.get(land).sure.has(x));
  const here = (id) => `Här ${I(id).kind === 'river' ? 'rinner' : 'ligger'} ${id}.`;
  const some = (list, n = 3) => shuffle(rng, list).slice(0, n);

  // Kartan med en älv eller sjö markerad. Landskapen är vita, så att det röda syns.
  const marked = (kind) => () => {
    const id = pick(rng, kind === 'lake' ? lakes : w.rivers);
    const wrong = level >= 4 ? nearest(w, id, pool(kind)) : some(pool(kind).filter((x) => x !== id));
    const map = { crop: I(id).region.crop, plain: true };
    return {
      ask: `${V(kind).which} är markerad på kartan?`,
      show: { kind: 'map', focus: id, map: { ...map, classes: { [id]: 'mark' } } },
      answer: choice(rng, id, wrong),
      solution: id,
      explain: here(id),
      reveal: { shown: { kind: 'map', focus: id, map: { ...map, classes: { [id]: 'right' }, labels: [label(w, id)], fontSize: showSize(map.crop, 17) } } },
    };
  };

  // Tryck på rätt älv eller sjö. Landet väljer utsnittet för sjöarna, i
  // Sverige hela Norrland för sjöarna i norr som ligger glest.
  const tap = (kind) => () => {
    const id = pick(rng, kind === 'lake' ? lakes : w.rivers);
    const crop = kind === 'lake' ? lakeTapCrop(w, id) : I(id).region.crop;
    return {
      ask: kind === 'lake' ? `Var ligger ${id}? Tryck på sjön.` : `Var rinner ${id}? Tryck på ${V('river').the}.`,
      show: null,
      answer: { kind: 'map', pick: kind, target: id, map: { crop, plain: level === 5 } },
      solution: id,
      explain: here(id),
      reveal: { map: { crop, classes: { [id]: 'right' }, labels: [label(w, id)], fontSize: facitSize(crop) } },
    };
  };

  // Störst eller minst av fyra sjöar. Bara när skillnaden är tydlig.
  const size = () => {
    const small = level >= 3 && rng() < 0.4;
    const four = some(lakes, 4).sort((p, q) => (small ? 1 : -1) * (I(p).area - I(q).area));
    const [a, b] = four.map((x) => I(x).area);
    if (Math.max(a, b) < Math.min(a, b) * 1.25) return null;
    const id = four[0];
    const fact = small ? null : w.c.lakeFacts[id];
    return {
      ask: `Vilken av sjöarna är ${small ? 'minst' : 'störst'}?`,
      show: null,
      answer: choice(rng, id, four.slice(1)),
      solution: id,
      explain: fact ?? `${id} är ${small ? 'minst' : 'störst'} av de fyra.`,
    };
  };

  // Landskap som inte rör vid vattnet, helst sådana som ligger nära.
  const dryLands = (id, lands) => {
    const nb = lands.flatMap((x) => I(x).neighbors);
    return [...new Set([...shuffle(rng, nb), ...shuffle(rng, w.landskap)])].filter((x) => !wet(x, id));
  };

  const lakeIn = () => {
    const id = pick(rng, w.lakes.filter((x) => item(x).in.length === 1));
    const [land] = item(id).in;
    return {
      ask: `I ${low(unit.which)} ligger ${id}?`,
      show: null,
      answer: choice(rng, land, dryLands(id, [land]).slice(0, 3)),
      solution: land,
      explain: `${id} ligger i ${land}.`,
    };
  };

  const lakeNot = () => {
    const id = pick(rng, w.lakes.filter((x) => item(x).in.length >= 3));
    const odd = dryLands(id, item(id).in)[0];
    return {
      ask: `Tre av ${unit.manyThe} når fram till ${id}. ${unit.it} gör det inte?`,
      show: null,
      answer: choice(rng, odd, some(item(id).in)),
      solution: odd,
      explain: `${id} ligger i ${listing(item(id).in)}.`,
    };
  };

  const riverIn = () => {
    const id = pick(rng, w.rivers);
    const land = pick(rng, item(id).through);
    const flows = `${id} rinner genom ${listing(item(id).through)}.`;
    if (rng() < 0.5) {
      return {
        ask: `Genom ${low(unit.which)} rinner ${id}?`,
        show: null,
        answer: choice(rng, land, dryLands(id, item(id).through).slice(0, 3)),
        solution: land,
        explain: flows,
      };
    }
    const dry = w.rivers.filter((x) => !wet(land, x));
    return {
      ask: `${V('river').which} rinner genom ${land}?`,
      show: null,
      answer: choice(rng, id, level >= 4 ? nearest(w, id, dry) : some(dry)),
      solution: id,
      explain: flows,
    };
  };

  const riverNot = () => {
    const land = pick(rng, w.landskap.filter((x) => riversIn(x).length >= 3));
    const rest = some(riversIn(land));
    const odd = pick(rng, nearest(w, rest[0], w.rivers.filter((x) => !wet(land, x))));
    return {
      ask: `Tre av ${V('river').manyThe} rinner genom ${land}. Vilken gör det inte?`,
      show: null,
      answer: choice(rng, odd, rest),
      solution: odd,
      explain: `${odd} rinner genom ${listing(item(odd).through)}.`,
    };
  };

  // Orten har namn efter älven, så svaret går att klura ut.
  const mouthName = () => {
    const named = w.rivers.filter((x) => I(x).named);
    if (!named.length) return null;
    const id = pick(rng, named);
    return {
      ask: `${V('river').which} rinner ut vid ${I(id).town}?`,
      show: null,
      answer: choice(rng, id, lookalikes(rng, w, id, { pool: w.rivers })),
      solution: id,
      explain: `${id} rinner ut i ${I(id).mouth}.`,
    };
  };

  const mouthSea = () => {
    const id = pick(rng, w.rivers);
    const seas = [...new Set(w.rivers.map((x) => I(x).sea))].filter((x) => x !== I(id).sea && x !== id);
    return {
      ask: `Var rinner ${id} ut?`,
      show: null,
      answer: choice(rng, I(id).sea, some(seas)),
      solution: I(id).sea,
      explain: `${id} rinner ut i ${I(id).mouth}.`,
    };
  };

  const mouthTown = () => {
    const hard = w.rivers.filter((x) => I(x).town && !I(x).named);
    const id = pick(rng, hard);
    return {
      ask: `Vid ${low(V('city').which)} rinner ${id} ut?`,
      show: null,
      answer: choice(rng, I(id).town, some(hard.filter((x) => x !== id)).map((x) => I(x).town)),
      solution: I(id).town,
      explain: `${id} rinner ut i ${I(id).mouth}.`,
    };
  };

  // Älvarna är numrerade från norr till söder efter var de rinner ut. Två
  // grannar i den ordningen mynnar för nära varandra för att skilja åt. De
  // som rinner ut i en annan älv kommer inte med.
  const order = () => {
    const north = rng() < 0.5;
    const four = some(w.rivers.filter((x) => !w.rivers.includes(I(x).sea)), 4).sort((p, q) => (north ? 1 : -1) * (I(p).num - I(q).num));
    if (Math.abs(I(four[0]).num - I(four[1]).num) < 2) return null;
    const id = four[0];
    return {
      ask: `Vilken av ${V('river').manyThe} rinner ut längst ${north ? 'norrut' : 'söderut'}?`,
      show: null,
      answer: choice(rng, id, four.slice(1)),
      solution: id,
      explain: `${id} rinner ut i ${I(id).mouth}, längst ${north ? 'norrut' : 'söderut'} av de fyra.`,
    };
  };

  const shape = () => {
    const id = pick(rng, w.lakes);
    const rot = level >= 4 ? pick(rng, [90, 180, 270]) : 0;
    const flip = level === 5;
    return {
      ask: flip ? 'Sjön är både vriden och spegelvänd. Vilken är det?' : rot ? 'Sjön har snurrat. Vilken är det?' : 'Vilken sjö har den här formen?',
      show: { kind: 'shape', id, rot, flip },
      answer: choice(rng, id, some(w.lakes.filter((x) => x !== id))),
      solution: id,
      explain: rot ? `Så här ser ${id} ut på rätt håll.` : `Det var ${id}.`,
      reveal: rot ? { shape: id } : undefined,
    };
  };

  const byLevel = [
    null,
    [marked('lake'), tap('lake'), size, mouthName],
    [marked('lake'), marked('river'), tap('lake'), size, mouthName, lakeIn],
    [marked('river'), tap('lake'), tap('river'), lakeIn, riverIn, mouthSea, order, shape],
    [marked('river'), tap('river'), lakeNot, riverIn, mouthSea, mouthTown, order, shape],
    [marked('river'), tap('river'), lakeNot, riverNot, mouthTown, order, shape],
  ][level];
  for (let tries = 0; tries < 200; tries++) {
    const p = pick(rng, byLevel)();
    if (p) return p;
  }
  throw new Error('vatten: hittade ingen uppgift');
}

// ---------- Landsdelar ----------

const GREY = '#eeeeee';
const COMPASS = [
  ['nordligaste', 'norrut', (box) => box[1]],
  ['sydligaste', 'söderut', (box) => -box[3]],
  ['västligaste', 'västerut', (box) => box[0]],
  ['östligaste', 'österut', (box) => -box[2]],
];

// Landsdelarna är bara tre (USA:s regioner fyra), så de står alltid i samma ordning.
const partChoice = (w, part) => ({ kind: 'choice', options: w.c.parts.map((p) => w.c.partNames[p]), correct: w.c.parts.indexOf(part) });

// Landsdelarna som gränsar till varandra, som par i landets ordning.
export function partPairs(w) {
  const near = (p, q) => w.parts[p].some((id) => w.info.get(id).neighbors.some((x) => w.info.get(x).part === q));
  return w.c.parts.flatMap((p, i) => w.c.parts.slice(i + 1).filter((q) => near(p, q)).map((q) => [p, q]));
}

const DRY = { rivers: false, lakes: false };
const allIn = (ids, value) => Object.fromEntries(ids.map((id) => [id, value]));
const partFills = (w) => Object.assign({}, ...w.c.parts.map((p) => allIn(w.parts[p], w.c.partFill[p])));

// De enklare kartfrågorna, där flera svar är rätt. De används både i Landsdelar
// och i Pluggkort. plain: kartan är vit i stället för färgad efter landsdel.
// only: Alaska och Hawaii ligger i egna rutor och går inte att trycka på.
function tapAny(w, accept, { plain, ...rest }) {
  return {
    show: null,
    answer: {
      kind: 'map',
      pick: 'landskap',
      target: accept[0],
      accept,
      only: w.landskap.filter((id) => !w.info.get(id).inset),
      map: { ...DRY, plain, fills: plain ? {} : partFills(w) },
    },
    ...rest,
  };
}

// Namnet mitt i landsdelen på kartan.
function partName(w, p) {
  const [x, y, cw, ch] = partCrop(w.geo, p);
  return { text: (w.c.partShort ?? w.c.partNames)[p], at: [x + cw / 2, y + ch / 2] };
}

// Peka ut ett landskap på gränsen mellan två landsdelar. Båda sidorna är rätt.
export function borderQuestion(w, [p, q], plain = false) {
  const N = w.c.partNames;
  const side = (from, to) => w.parts[from].filter((id) => w.info.get(id).neighbors.some((x) => w.info.get(x).part === to));
  const a = side(p, q);
  const b = side(q, p);
  // Namnet står en bit från gränsen, bland landskapen som inte ligger vid den.
  const name = (part, edge) => {
    const inner = w.parts[part].filter((id) => !edge.includes(id) && !w.info.get(id).inset).map((id) => w.geo.byId.get(id).center);
    if (!inner.length) return partName(w, part);
    return { text: (w.c.partShort ?? N)[part], at: [0, 1].map((i) => inner.reduce((sum, c) => sum + c[i], 0) / inner.length) };
  };
  return tapAny(w, [...a, ...b], {
    plain,
    ask: `Peka ut ${W(w, 'landskap').a} på gränsen mellan ${N[p]} och ${N[q]}.`,
    solution: `${N[p]} och ${N[q]}`,
    explain: `${listing(a)} ${inDel(w, p)} gränsar till ${listing(b)} ${inDel(w, q)}.`,
    // Bara de som ligger vid gränsen är färgade, var sida i sin landsdels färg.
    reveal: {
      map: {
        ...DRY,
        plain: true,
        fills: { ...allIn(a, w.c.partFill[p]), ...allIn(b, w.c.partFill[q]) },
        classes: allIn([...a, ...b], 'edge'),
        labels: [name(p, a), name(q, b)],
        fontSize: textSize(w.geo.view, 22),
      },
    },
  });
}

// Var ligger Västra USA? Alla landskap i landsdelen är rätt, även Alaska och Hawaii.
export function partQuestion(w, part) {
  const name = w.c.partNames[part];
  const q = tapAny(w, w.parts[part], {
    plain: false,
    ask: `Var ligger ${name}? Tryck på ${W(w, 'landskap').a} där.`,
    solution: name,
    explain: `Här ligger ${name}.`,
    reveal: { map: { ...DRY, plain: true, classes: allIn(w.parts[part], 'right') } },
  });
  delete q.answer.only;
  return q;
}

function landsdelar(w, rng, level) {
  const I = (id) => w.info.get(id);
  const N = w.c.partNames;
  const PARTS = w.c.parts;
  const PART_FILL = w.c.partFill;
  const unit = W(w, 'landskap');
  const del = W(w, 'part');
  const part = pick(rng, PARTS);
  const mine = w.parts[part];
  const some = (list, n = 3) => shuffle(rng, list).slice(0, n);
  const flat = { rivers: false, lakes: false };
  const paint = (ids, color) => Object.fromEntries(ids.map((id) => [id, color]));
  const touches = (id, p) => I(id).neighbors.some((x) => I(x).part === p);
  // Landskap utanför landsdelen. På de svårare nivåerna helst de som ligger intill.
  const outside = (p) => {
    const all = shuffle(rng, w.landskap.filter((x) => I(x).part !== p));
    return level >= 3 ? [...all.filter((x) => touches(x, p)), ...all.filter((x) => !touches(x, p))] : all;
  };
  // Facit: landsdelen färgad på Sverigekartan, med namnet utsatt.
  const facit = (p, more = {}) => ({
    kind: 'map',
    map: { ...flat, plain: true, fills: paint(w.parts[p], PART_FILL[p]), labels: [partName(w, p)], fontSize: showSize(w.geo.view, 20), ...more },
  });

  const coloured = () => ({
    ask: `${del.which} är färgad på kartan?`,
    show: { kind: 'map', map: { ...flat, plain: true, fills: paint(mine, '#ffd23f') } },
    answer: partChoice(w, part),
    solution: N[part],
    explain: `Det färgade är ${N[part]}.`,
    reveal: { shown: facit(part) },
  });

  // Vilket landskap som helst i landsdelen är rätt.
  const tapPart = () => ({
    ask: `Tryck på ${unit.a} ${inDel(w, part)}.`,
    show: null,
    answer: {
      kind: 'map',
      pick: 'landskap',
      target: mine[0],
      accept: mine,
      map: { ...flat, plain: level >= 3, fills: level === 1 ? Object.assign({}, ...PARTS.map((p) => paint(w.parts[p], PART_FILL[p]))) : {} },
    },
    solution: N[part],
    explain: `Här ligger ${N[part]}.`,
    reveal: { map: { ...flat, plain: true, classes: paint(mine, 'right'), labels: [partName(w, part)], fontSize: facitSize(w.geo.view) } },
  });

  const anyBorder = () => borderQuestion(w, pick(rng, partPairs(w)), level >= 3);

  const whichPart = () => {
    const id = pick(rng, mine);
    return {
      ask: `I ${low(del.which)} ligger ${id}?`,
      show: null,
      answer: partChoice(w, part),
      solution: N[part],
      explain: `${id} ligger ${inDel(w, part)}.`,
    };
  };

  const markedPart = () => {
    const id = pick(rng, mine);
    return {
      ask: `I ${low(del.which)} ligger ${unit.marked}?`,
      show: { kind: 'map', map: { ...flat, plain: true, classes: { [id]: 'mark' } } },
      answer: partChoice(w, part),
      solution: N[part],
      explain: `Det är ${id}, som ligger ${inDel(w, part)}.`,
      reveal: { shown: facit(part, { classes: { [id]: 'right' } }) },
    };
  };

  const inPart = () => {
    const id = pick(rng, mine);
    return {
      ask: `${unit.which} ligger ${inDel(w, part)}?`,
      show: null,
      answer: choice(rng, id, outside(part).slice(0, 3)),
      solution: id,
      explain: `${id} ligger ${inDel(w, part)}.`,
    };
  };

  const notInPart = () => {
    if (mine.length < 3) return null;
    const [odd] = outside(part);
    return {
      ask: `${unit.which} ligger inte ${inDel(w, part)}?`,
      show: null,
      answer: choice(rng, odd, some(mine)),
      solution: odd,
      explain: `${odd} ligger ${inDel(w, I(odd).part)}.`,
    };
  };

  const count = () => ({
    ask: `Hur många ${unit.many} har ${N[part]}?`,
    show: null,
    answer: numChoice(rng, mine.length, [1, 2, 3]),
    solution: String(mine.length),
    explain: `${N[part]} har ${mine.length} ${unit.many}: ${listing(mine)}.`,
  });

  const shape = () => {
    const rot = level >= 3 ? pick(rng, [90, 180, 270]) : 0;
    const flip = level === 5;
    return {
      ask: flip ? `${cap(del.the)} är både vriden och spegelvänd. Vilken är det?` : rot ? `${cap(del.the)} har snurrat. Vilken är det?` : `${del.which} har den här formen?`,
      show: { kind: 'shape', ids: mine, rot, flip },
      answer: partChoice(w, part),
      solution: N[part],
      explain: `Det var ${N[part]}.`,
      reveal: { shown: facit(part) },
    };
  };

  // Landskapet som når längst åt ett håll. Bara när det leder med en mil.
  // Alaska och Hawaii ligger i egna rutor och kan inte jämföras på kartan.
  const extreme = () => {
    const [word, toward, edge] = pick(rng, COMPASS);
    const at = (id) => edge(w.geo.byId.get(id).box);
    const [id, next, ...rest] = mine.filter((x) => !I(x).inset).sort((p, q) => at(p) - at(q));
    if (rest.length < 2 || at(next) - at(id) < 10) return null;
    return {
      ask: `${unit.it} är ${w.c.partOf[part]} ${word} ${unit.one}?`,
      show: null,
      answer: choice(rng, id, level >= 5 ? [next, ...rest.slice(0, 2)] : some([next, ...rest])),
      solution: id,
      explain: `${id} når längst ${toward} ${inDel(w, part)}.`,
    };
  };

  // Landskapen i landsdelen som gränsar till en annan landsdel.
  const border = (onMap) => () => {
    const to = pick(rng, PARTS.filter((p) => p !== part));
    const edge = mine.filter((x) => touches(x, to));
    const inner = mine.filter((x) => !touches(x, to));
    if (edge.length < 2 || edge.length > 3 || inner.length < (onMap ? 2 : 3)) return null;
    if (!onMap) {
      const id = pick(rng, edge);
      return {
        ask: `${unit.which} ${inDel(w, part)} gränsar till ${N[to]}?`,
        show: null,
        answer: choice(rng, id, some(inner)),
        solution: id,
        explain: `${id} gränsar till ${listing(I(id).neighbors.filter((x) => I(x).part === to))} ${inDel(w, to)}.`,
      };
    }
    const crop = cropFor(w.geo, [...mine, ...w.parts[to]].filter((x) => !I(x).inset));
    const base = { ...flat, crop, fills: paint(w.landskap.filter((x) => !mine.includes(x)), GREY), fontSize: textSize(crop, 21) };
    return {
      ask: `Tryck på de ${['', '', 'två', 'tre'][edge.length]} ${unit.many} ${inDel(w, part)} som gränsar till ${N[to]}.`,
      show: null,
      answer: { kind: 'mapset', pick: 'landskap', targets: edge, only: mine, map: level >= 5 ? { ...flat, crop, plain: true } : base },
      solution: edge.join(', '),
      explain: `${listing(edge)} gränsar till ${N[to]}.`,
      reveal: { map: { ...base, classes: paint(edge, 'right'), labels: edge.map((x) => label(w, x)) } },
    };
  };

  // Älvar och sjöar som håller sig i en enda landsdel.
  const waterPart = () => {
    const kind = pick(rng, ['river', 'lake']);
    const id = pick(rng, (kind === 'river' ? w.rivers : w.lakes).filter((x) => I(x).parts.length === 1));
    const it = w.geo.byId.get(id);
    const [p] = I(id).parts;
    return {
      ask: `I ${low(del.which)} ${kind === 'river' ? 'rinner' : 'ligger'} ${id}?`,
      show: null,
      answer: partChoice(w, p),
      solution: N[p],
      explain: kind === 'river' ? `${id} rinner genom ${listing(it.through)}, ${inDel(w, p)}.` : `${id} ligger i ${listing(it.in)}, ${inDel(w, p)}.`,
    };
  };

  // … och de som delas av två landsdelar.
  const twoParts = () => {
    const kind = pick(rng, ['river', 'lake']);
    const list = kind === 'river' ? w.rivers : w.lakes;
    const shared = list.filter((x) => I(x).parts.length === 2);
    if (!shared.length) return null;
    const id = pick(rng, shared);
    const [a, b] = PARTS.filter((p) => I(id).parts.includes(p)).map((p) => N[p]);
    const it = w.geo.byId.get(id);
    return {
      ask: `${W(w, kind).which} ${kind === 'river' ? 'rinner genom' : 'ligger i'} både ${a} och ${b}?`,
      show: null,
      answer: choice(rng, id, some(list.filter((x) => I(x).parts.length === 1))),
      solution: id,
      explain: kind === 'river' ? `${id} rinner genom ${listing(it.through)}.` : `${id} ligger i ${listing(it.in)}.`,
    };
  };

  const byLevel = [
    null,
    [coloured, whichPart, inPart, tapPart, anyBorder],
    [coloured, whichPart, markedPart, notInPart, tapPart, anyBorder, shape],
    [markedPart, inPart, notInPart, tapPart, anyBorder, count, shape, extreme, waterPart],
    [markedPart, count, shape, extreme, border(false), border(true), waterPart, twoParts],
    [notInPart, shape, extreme, border(false), border(true), waterPart, twoParts],
  ][level];
  for (let tries = 0; tries < 200; tries++) {
    const p = pick(rng, byLevel)();
    if (p) return p;
  }
  throw new Error('landsdelar: hittade ingen uppgift');
}

// ---------- Orter ----------

// En ort räknas inte som fel svar på en fråga om en sjö förrän den ligger så
// här långt därifrån. Uppsala och Eskilstuna ligger nära Mälaren utan att ligga vid den.
const LAKE_FAR_KM = 25;

function orter(w, rng, level) {
  const I = (id) => w.info.get(id);
  const N = w.c.partNames;
  const unit = W(w, 'landskap');
  const del = W(w, 'part');
  const ort = W(w, 'city');
  const some = (list, n = 3) => shuffle(rng, list).slice(0, n);
  // Lätta nivåer frågar om stora orter, den svåraste bara om de mindre.
  const known = w.cities.filter((c) => (level === 5 ? c.l >= 2 : c.l <= [0, 1, 2, 2, 3][level]));
  // Orter på kartan över landsdelen: inte de i Alaskas och Hawaiis rutor.
  const mapped = (list) => list.filter((c) => !c.inset);
  // Orter i ett enda landskap. Stockholm och Göteborg ligger i två.
  const single = (list) => list.filter((c) => c.in.length === 1);
  const inLand = (land) => `${I(land).island ? 'på' : 'i'} ${land}`;
  const where = (c) => (c.in.length > 1 ? `i ${listing(c.in)}` : inLand(c.in[0]));
  const dist = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
  const far = (lake) => (c) => c.toLake.get(lake) > LAKE_FAR_KM;
  const atLake = (lake, list = w.cities) => list.filter((c) => c.lake === lake);
  const ids = (list) => list.map((c) => c.id);
  // Namnet står ovanför pricken, inskjutet så att det inte hamnar utanför kartans kant.
  const nameAbove = (c, fs, [x, , cw]) => {
    const half = c.id.length * fs * 0.33;
    return { text: c.id, at: [Math.min(Math.max(c.at[0], x + half), x + cw - half), c.at[1] - fs * 1.3] };
  };

  const cityLand = () => {
    const c = pick(rng, single(known));
    const [land] = c.in;
    const close = [...shuffle(rng, I(land).neighbors), ...shuffle(rng, w.parts[c.part])];
    const wrong = [...new Set([...(level >= 3 ? close : []), ...shuffle(rng, w.landskap)])].filter((x) => x !== land);
    return {
      ask: `I ${low(unit.which)} ligger ${c.id}?`,
      show: null,
      answer: choice(rng, land, wrong.slice(0, 3)),
      solution: land,
      explain: `${c.id} ligger ${inLand(land)}.`,
    };
  };

  const cityPart = () => {
    const c = pick(rng, known);
    return {
      ask: `I ${low(del.which)} ligger ${c.id}?`,
      show: null,
      answer: partChoice(w, c.part),
      solution: N[c.part],
      explain: `${c.id} ligger ${where(c)}, ${inDel(w, c.part)}.`,
    };
  };

  const cityLake = () => {
    // Alla länder har inte kända orter vid sjöar på de lätta nivåerna.
    const byLake = known.filter((x) => x.lake);
    if (!byLake.length) return null;
    const c = pick(rng, byLake);
    const other = w.lakes.filter((x) => far(x)(c));
    // De svårare nivåerna väljer bland sjöarna som ligger närmast.
    const wrong = level >= 3 ? [...other].sort((p, q) => c.toLake.get(p) - c.toLake.get(q)).slice(0, 3) : some(other);
    return {
      ask: `Vid vilken sjö ligger ${c.id}?`,
      show: null,
      answer: choice(rng, c.lake, wrong),
      solution: c.lake,
      explain: `${c.id} ligger vid ${c.lake}.`,
    };
  };

  const lakeCity = () => {
    const byLake = known.filter((x) => x.lake);
    if (!byLake.length) return null;
    const c = pick(rng, byLake);
    const dry = shuffle(rng, known.filter(far(c.lake)));
    // Helst orter vid andra sjöar när det ska vara svårt.
    const wrong = level >= 3 ? [...dry.filter((x) => x.lake), ...dry.filter((x) => !x.lake)] : dry;
    if (wrong.length < 3) return null;
    return {
      ask: `${ort.which} ligger vid ${c.lake}?`,
      show: null,
      answer: choice(rng, c.id, ids(wrong.slice(0, 3))),
      solution: c.id,
      explain: `${c.id} ligger vid ${c.lake}.`,
    };
  };

  const lakeNot = () => {
    const lakes = w.lakes.filter((x) => atLake(x).length >= 3);
    if (!lakes.length) return null;
    const lake = pick(rng, lakes);
    const odd = pick(rng, w.cities.filter((c) => c.lake && far(lake)(c)));
    return {
      ask: `Tre av ${ort.manyThe} ligger vid ${lake}. Vilken gör det inte?`,
      show: null,
      answer: choice(rng, odd.id, ids(some(atLake(lake)))),
      solution: odd.id,
      explain: `${odd.id} ligger vid ${odd.lake}.`,
    };
  };

  // Orter i andra landskap, helst i grannlandskapen när det ska vara svårt.
  const elsewhere = (land, list) => {
    const out = shuffle(rng, single(list).filter((c) => c.in[0] !== land));
    const nb = (c) => I(land).neighbors.includes(c.in[0]);
    return level >= 3 ? [...out.filter(nb), ...out.filter((c) => !nb(c))] : out;
  };

  const landCity = () => {
    const c = pick(rng, single(known));
    const [land] = c.in;
    return {
      ask: `${ort.which} ligger ${inLand(land)}?`,
      show: null,
      answer: choice(rng, c.id, ids(elsewhere(land, known).slice(0, 3))),
      solution: c.id,
      explain: `${c.id} ligger ${inLand(land)}.`,
    };
  };

  const landNot = () => {
    const home = (land) => single(w.cities).filter((c) => c.in[0] === land);
    const land = pick(rng, w.landskap.filter((x) => home(x).length >= 3));
    const [odd] = elsewhere(land, w.cities);
    return {
      ask: `Tre av ${ort.manyThe} ligger ${inLand(land)}. Vilken gör det inte?`,
      show: null,
      answer: choice(rng, odd.id, ids(some(home(land)))),
      solution: odd.id,
      explain: `${odd.id} ligger ${inLand(odd.in[0])}.`,
    };
  };

  // Kartans norr är inte riktigt samma som kompassens långt från mitten, så
  // den som vinner ska göra det med sex mil.
  const north = () => {
    const up = rng() < 0.5;
    const [c, next, ...rest] = some(mapped(known), 4).sort((p, q) => (up ? 1 : -1) * (p.at[1] - q.at[1]));
    if (Math.abs(c.at[1] - next.at[1]) < 60) return null;
    return {
      ask: `Vilken av ${ort.manyThe} ligger längst ${up ? 'norrut' : 'söderut'}?`,
      show: null,
      answer: choice(rng, c.id, ids([next, ...rest])),
      solution: c.id,
      explain: `${c.id} ligger längst ${up ? 'norrut' : 'söderut'} av de fyra, ${where(c)}.`,
    };
  };

  // En prick på kartan över landsdelen. Vilken ort är det?
  const dot = () => {
    const c = pick(rng, mapped(known));
    const crop = zoneCrop(w, c.zone);
    const same = mapped(w.cities).filter((x) => x !== c && x.zone === c.zone);
    // Lätt: orter långt bort. Svårt: de närmaste, men inte så nära att prickarna täcker varandra.
    const wrong =
      level >= 4
        ? same.filter((x) => dist(x, c) >= 25).sort((p, q) => dist(p, c) - dist(q, c))
        : shuffle(rng, same.filter((x) => x.l <= c.l + 1 && dist(x, c) >= (level >= 3 ? 60 : 120)));
    if (wrong.length < 3) return null;
    const map = { crop, plain: level === 5, pin: c.at };
    const fs = showSize(crop, 17);
    return {
      ask: `${ort.which} ligger vid pricken?`,
      show: { kind: 'map', map },
      answer: choice(rng, c.id, ids(wrong.slice(0, 3))),
      solution: c.id,
      explain: `${c.id} ligger ${where(c)}.`,
      reveal: { shown: { kind: 'map', map: { ...map, labels: [nameAbove(c, fs, crop)], fontSize: fs } } },
    };
  };

  // Fyra prickar med bokstäver. Vilken är orten?
  const LETTERS = ['A', 'B', 'C', 'D'];
  const dots = () => {
    const zone = pick(rng, Object.keys(w.zones));
    const crop = zoneCrop(w, zone);
    const gap = Math.max(crop[2], crop[3]) * 0.13;
    const four = [];
    for (const c of shuffle(rng, mapped(known).filter((x) => x.zone === zone))) {
      if (four.length < 4 && four.every((x) => dist(x, c) >= gap)) four.push(c);
    }
    if (four.length < 4) return null;
    const correct = randInt(rng, 0, 3);
    const fs = showSize(crop, 15);
    const pins = (facit) => four.map((c, i) => ({ at: c.at, text: LETTERS[i], cls: facit && i === correct ? 'right' : '' }));
    const map = { crop, fontSize: fs };
    return {
      ask: `Vilken prick är ${four[correct].id}?`,
      show: { kind: 'map', map: { ...map, pins: pins(false) } },
      answer: { kind: 'choice', options: LETTERS, correct },
      solution: LETTERS[correct],
      explain: four.map((c, i) => `${LETTERS[i]} är ${c.id}`).join(', ') + '.',
      reveal: { shown: { kind: 'map', map: { ...map, pins: pins(true), labels: [nameAbove(four[correct], fs, crop)] } } },
    };
  };

  const tapLand = () => {
    const c = pick(rng, mapped(single(known)));
    const [land] = c.in;
    const crop = zoneCrop(w, c.zone);
    const fs = facitSize(crop);
    return {
      ask: `I ${low(unit.which)} ligger ${c.id}? Tryck på ${unit.the}.`,
      show: null,
      answer: { kind: 'map', pick: 'landskap', target: land, map: { crop, plain: level === 5, rivers: false } },
      solution: land,
      explain: `${c.id} ligger ${inLand(land)}.`,
      reveal: { map: { crop, rivers: false, classes: { [land]: 'right' }, pin: c.at, labels: [nameAbove(c, fs, crop)], fontSize: fs } },
    };
  };

  const byLevel = [
    null,
    [cityPart, cityLand, cityLake, dot],
    [cityPart, cityLand, cityLake, lakeCity, landCity, dot, dots],
    [cityLand, cityLake, lakeCity, landCity, tapLand, dot, dots, north],
    [cityLand, lakeCity, lakeNot, landNot, tapLand, dot, dots, north],
    [cityLand, lakeNot, landNot, tapLand, dot, dots, north],
  ][level];
  for (let tries = 0; tries < 200; tries++) {
    const p = pick(rng, byLevel)();
    if (p) return p;
  }
  throw new Error('orter: hittade ingen uppgift');
}

// ---------- Ut ----------

const MAKERS = { baklanges, vokaltjuven, soppa, flatan, gomda, ordmatte, gator, sen, udda, rakna, detektiven, vatten, landsdelar, orter, skuggan, galna, felkartan, zoomen };

export const TYPE_IDS = TYPES.map((t) => t.id);

// Ibland blir frågan själv galen: upp och ner, spegelvänd eller skakig.
// Ett ensamt ord tål allt. Rader med flera saker får bara skaka.
const TWIST_ALL = ['baklanges', 'vokaltjuven', 'soppa'];
const TWIST_SHAKE = ['sen', 'rakna', 'flatan'];
export const TWISTS = ['flip', 'mirror', 'wobble'];

export function twistFor(puzzle, rng = Math.random, chance = 0.4) {
  if (!puzzle.show) return null;
  const all = TWIST_ALL.includes(puzzle.type);
  if (!all && !TWIST_SHAKE.includes(puzzle.type)) return null;
  if (rng() >= chance) return null;
  return all ? pick(rng, TWISTS) : 'wobble';
}

export function makePuzzle(world, type, level, rng = Math.random, seen = new Set()) {
  const lv = Math.min(5, Math.max(1, Math.round(level)));
  const p = MAKERS[type](world, rng, lv, seen);
  return { type, level: lv, ...p };
}

// Stämmer svaret? given är ett index (choice, shapes), en sträng (tiles),
// ett id (map) eller en lista av id (mapset). En karta kan godta flera
// ställen (accept), till exempel vilket landskap som helst i en landsdel.
export function isRight(puzzle, given) {
  const a = puzzle.answer;
  if (a.kind === 'choice' || a.kind === 'shapes') return given === a.correct;
  if (a.kind === 'tiles') return given === lettersOf(a.word);
  if (a.kind === 'map') return a.accept ? a.accept.includes(given) : given === a.target;
  return Array.isArray(given) && given.length === a.targets.length && a.targets.every((x) => given.includes(x));
}
