import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VoteGame, optionsFor } from '../js/omrostning.js';
import { LEVELS } from '../js/game.js';
import { buildGeo } from '../js/klur-map.js';
import { buildWorld, isRight, lettersOf, TYPE_IDS } from '../js/klur-puzzles.js';
import { COUNTRIES } from '../js/lander.js';

const worldOf = (c) => buildWorld(buildGeo(JSON.parse(readFileSync(new URL(`../${c.data}`, import.meta.url))), c));
const worlds = COUNTRIES.map(worldOf);
const [world] = worlds;

// Deterministisk slump (mulberry32) så att testerna går att upprepa.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const trio = [
  { alias: 'Ada', level: 'barn' },
  { alias: 'Bo', level: 'normal' },
  { alias: 'Cy', level: 'nord' },
];

const setup = (opts = {}) => new VoteGame({ players: trio, world, rng: seeded(opts.seed ?? 1), questions: 3, ...opts });

const isChoice = (a) => a.kind === 'choice' || a.kind === 'shapes';

// Rätt och fel svar på kluringen som spelaren ser den.
function rightAnswer({ answer: a }) {
  if (isChoice(a)) return a.correct;
  if (a.kind === 'tiles') return lettersOf(a.word);
  return a.kind === 'map' ? a.target : [...a.targets];
}

function wrongAnswer({ answer: a }) {
  if (isChoice(a)) return (a.correct + 1) % a.options.length;
  if (a.kind === 'tiles') return lettersOf(a.word).slice(1);
  return a.kind === 'map' ? 'Ingenstans' : a.targets.slice(1);
}

// Alla svarar: rätt eller fel enligt `right`, med insatsen `bet`.
function everyoneVotes(v, right, bet = 2) {
  while (v.phase === 'handover') {
    const id = v.voter().id;
    v.show();
    const p = v.puzzleFor();
    assert.ok(v.vote(right(id) ? rightAnswer(p) : wrongAnswer(p), bet));
  }
}

function playOn(v, right) {
  everyoneVotes(v, right);
  v.reveal();
  v.next();
}

test('omröstning: alla svarar i tur och ordning innan svaren visas', () => {
  const v = setup();
  const seen = [];
  while (v.phase === 'handover') {
    seen.push(v.voter().id);
    assert.equal(v.vote(rightAnswer(v.puzzleFor()), 1), false, 'svarar inte innan frågan visas');
    v.reveal();
    assert.equal(v.results, null, 'inget visas förrän alla har svarat');
    v.show();
    assert.ok(v.vote(rightAnswer(v.puzzleFor()), 1));
  }
  assert.deepEqual(seen.sort(), [0, 1, 2]);
  assert.equal(v.phase, 'ready');
  v.reveal();
  assert.equal(v.phase, 'reveal');
});

test('omröstning: rätt ger insatsen och fel drar av den, för alla sorter i alla länder', () => {
  for (const w of worlds) {
    for (const type of TYPE_IDS) {
      const v = setup({ world: w, categories: [type], questions: 10 });
      while (v.phase !== 'over') {
        assert.equal(v.puzzle.type, type);
        const before = v.players.map((p) => p.score);
        everyoneVotes(v, (id) => id !== 1, 3);
        v.reveal();
        assert.deepEqual(v.players.map((p, i) => p.score - before[i]), [3, -3, 3], `${w.c.id} ${type}`);
        v.next();
      }
    }
  }
});

test('omröstning: insatsen måste vara 1–3 och svaret ett av alternativen', () => {
  const v = setup({ categories: ['landsdelar'] });
  v.show();
  const right = rightAnswer(v.puzzleFor());
  for (const bet of [0, 4, 1.5]) assert.equal(v.vote(right, bet), false);
  for (const given of [null, undefined]) assert.equal(v.vote(given, 1), false);
  if (isChoice(v.puzzle.answer)) assert.equal(v.vote(9, 1), false);
  assert.equal(v.answered(), 0);
  assert.ok(v.vote(right, 1));
});

test('omröstning: varje nivå ser rätt svar och sitt antal alternativ', () => {
  const v = setup({ questions: 60 });
  let choices = 0;
  while (v.phase !== 'over') {
    const full = v.puzzle.answer;
    trio.forEach((p, id) => {
      const mine = v.puzzleFor(id);
      assert.ok(isRight(mine, rightAnswer(mine)));
      if (!isChoice(full)) return;
      choices++;
      assert.equal(mine.answer.options.length, Math.min(LEVELS[p.level].options, full.options.length));
      assert.deepEqual(mine.answer.options[mine.answer.correct], full.options[full.correct]);
    });
    playOn(v, () => true);
  }
  assert.ok(choices > 30);
});

test('omröstning: den som börjar svara byts varje fråga', () => {
  const v = setup();
  const firsts = [];
  while (v.phase !== 'over') {
    firsts.push(v.voter().id);
    playOn(v, () => true);
  }
  assert.equal(new Set(firsts).size, 3);
});

test('omröstning: slutar efter valt antal frågor, och lika poäng delar segern', () => {
  const v = setup({ questions: 2 });
  for (let i = 0; i < 2; i++) playOn(v, (id) => id !== 2);
  assert.equal(v.phase, 'over');
  assert.deepEqual(v.winners().map((p) => p.alias), ['Ada', 'Bo']);
  assert.deepEqual(v.standings().map((p) => p.alias), ['Ada', 'Bo', 'Cy']);
  v.newMatch();
  assert.equal(v.number, 1);
  assert.deepEqual(v.players.map((p) => p.score), [0, 0, 0]);
});

test('omröstning: kluringarna blir svårare mot slutet, och barn gör dem lättare', () => {
  const levels = (players) => {
    const v = setup({ players, questions: 10 });
    const out = [];
    while (v.phase !== 'over') {
      out.push(v.puzzleLevel());
      playOn(v, () => true);
    }
    return [out[0], out[9]];
  };
  const all = (level) => trio.map((p) => ({ ...p, level }));
  assert.deepEqual(levels(all('barn')), [1, 2]);
  assert.deepEqual(levels(all('nord')), [2, 5]);
  assert.deepEqual(levels(trio), [1, 4]);
});

test('omröstning: optionsFor behåller kluringens ordning', () => {
  const view = optionsFor(seeded(3), { answer: { kind: 'choice', options: [...'abcdef'], correct: 4 } }, 3);
  assert.equal(view.length, 3);
  assert.ok(view.includes(4));
  assert.deepEqual(view, [...view].sort((a, b) => a - b));
  assert.equal(optionsFor(seeded(3), { answer: { kind: 'map' } }, 3), null);
});

test('omröstning: alla sorter går att spara och fortsätta, men ingen ser ett halvfärdigt svar', () => {
  for (const type of TYPE_IDS) {
    for (let seed = 1; seed <= 8; seed++) {
      const v = setup({ seed, categories: [type], players: trio.map((p) => ({ ...p, level: 'nord' })) });
      v.show();
      v.vote(rightAnswer(v.puzzleFor()), 2);
      v.show();
      const snap = JSON.parse(JSON.stringify(v.snapshot()));
      const back = VoteGame.restore(snap, { world, rng: seeded(2) });
      assert.equal(back.phase, 'handover');
      assert.equal(back.voter().id, v.voter().id);
      assert.equal(back.answered(), 1);
      assert.deepEqual(back.puzzle, JSON.parse(JSON.stringify(v.puzzle)));
      everyoneVotes(back, () => true);
      back.reveal();
      assert.ok(back.results.every((r) => r.points === 2));
    }
  }
  const snap = setup().snapshot();
  for (const bad of [null, { ...snap, v: 99 }, { ...snap, phase: 'konstig' }, { ...snap, puzzle: null }]) {
    assert.equal(VoteGame.restore(bad, { world }), null);
  }
});
