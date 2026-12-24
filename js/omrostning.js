// Hemlig omröstning: mobilen går runt och alla svarar i hemlighet på samma
// kluring, sedan visas allas svar samtidigt. Var och en satsar 1–3 poäng på
// hur säker den är: rätt ger insatsen, fel drar av den.
// Ren logik utan DOM, så att den går att testa i Node.
import { isRight, twistFor, TYPE_IDS } from './klur-puzzles.js';
import { LEVELS, MIN_STEPS, RULES, difficultyForRound, drawCategory, drawPuzzle, trimOptions } from './game.js';
import { randInt, shuffle } from './random.js';

// Ändras om snapshot() får ett nytt format, så att gamla sparningar ignoreras.
const SNAPSHOT_VERSION = 1;

export const VOTE_RULES = {
  questions: 10,
  minBet: 1,
  maxBet: 3,
};

// Antal frågor man kan välja på startskärmen.
export const QUESTION_COUNTS = [5, 10, 15];

const PHASES = ['handover', 'answer', 'ready', 'reveal', 'over'];

// Faser:
//   handover  mobilen ska till den som står på tur att svara
//   answer    den som har mobilen svarar och satsar i hemlighet
//   ready     alla har svarat, mobilen läggs i mitten
//   reveal    allas svar visas samtidigt
//   over      alla frågor är klara
export class VoteGame {
  constructor({ players, world, categories = TYPE_IDS, questions = VOTE_RULES.questions, rng = Math.random, rules = VOTE_RULES }) {
    this.rng = rng;
    this.rules = rules;
    this.world = world;
    this.seen = new Set(); // handskrivna kluringar som redan visats
    this.categories = [...new Set(categories)].filter((c) => TYPE_IDS.includes(c));
    if (this.categories.length === 0) this.categories = [...TYPE_IDS];
    this.total = Math.max(1, Math.round(questions) || rules.questions);
    this.players = players.map((p, i) => ({ id: i, alias: p.alias, level: p.level in LEVELS ? p.level : 'normal', score: 0 }));
    this.bag = [];
    this.lastCategory = null;
    this.newMatch();
  }

  newMatch() {
    for (const p of this.players) p.score = 0;
    this.number = 0;
    // Vem som svarar först byts varje fråga, med start hos en slumpad spelare.
    this.first = randInt(this.rng, 0, this.players.length - 1);
    this.nextQuestion();
  }

  nextQuestion() {
    this.number++;
    const levels = this.players.map((p) => LEVELS[p.level]);
    const puzzle = drawPuzzle(this.world, () => drawCategory(this, this.categories, this.rng), this.puzzleLevel(), this.rng, this.seen);
    // Alla får samma kluring, med så många alternativ som den högsta nivån
    // behöver. Var och en ser sedan sin nivås antal.
    this.puzzle = trimOptions(puzzle, Math.max(...levels.map((l) => l.options)), this.rng);
    this.twist = puzzle.level >= RULES.twistLevel ? twistFor(puzzle, this.rng, RULES.twistChance) : null;
    this.views = levels.map((l) => optionsFor(this.rng, this.puzzle, l.options));
    const n = this.players.length;
    const start = (this.first + this.number - 1) % n;
    this.order = Array.from({ length: n }, (_, i) => (start + i) % n);
    this.turn = 0;
    this.answers = this.players.map(() => null);
    this.results = null;
    this.phase = 'handover';
  }

  // Svårighetstrappan går från första till sista frågan, med minst MIN_STEPS
  // steg så att en kort match inte blir för svår.
  difficulty() {
    return difficultyForRound(this.number, Math.max(MIN_STEPS, this.total));
  }

  // Kluringens nivå (1–5): snittet av var spelarna ligger i sina trappor.
  // Barn gör kluringarna lite lättare för alla.
  puzzleLevel() {
    const d = this.difficulty();
    const sum = this.players.reduce((s, p) => s + LEVELS[p.level].from + (LEVELS[p.level].to - LEVELS[p.level].from) * d, 0);
    return Math.round(sum / this.players.length);
  }

  voter() {
    return this.players[this.order[this.turn]];
  }

  // Kluringen som spelaren får se den, med sin nivås antal alternativ.
  puzzleFor(id = this.voter().id) {
    const view = this.views[id];
    if (!view) return this.puzzle;
    const a = this.puzzle.answer;
    return { ...this.puzzle, answer: { ...a, options: view.map((i) => a.options[i]), correct: view.indexOf(a.correct) } };
  }

  answered() {
    return this.answers.filter(Boolean).length;
  }

  // Den som har fått mobilen visar frågan.
  show() {
    if (this.phase === 'handover') this.phase = 'answer';
  }

  // given är svaret på puzzleFor(), i samma form som isRight() tar. Returnerar
  // true om svaret togs emot.
  vote(given, bet) {
    if (this.phase !== 'answer' || given === null || given === undefined) return false;
    if (!Number.isInteger(bet) || bet < this.rules.minBet || bet > this.rules.maxBet) return false;
    const id = this.voter().id;
    const view = this.views[id];
    // Alternativen sparas som index i hela kluringen, så att allas svar går att jämföra.
    const own = view ? view[given] : given;
    if (own === undefined) return false;
    this.answers[id] = { given: own, bet };
    this.turn++;
    this.phase = this.turn < this.order.length ? 'handover' : 'ready';
    return true;
  }

  // Alla svar visas: rätt ger insatsen, fel drar av den.
  reveal() {
    if (this.phase !== 'ready') return;
    this.results = this.players.map((p) => {
      const a = this.answers[p.id];
      const correct = isRight(this.puzzle, a.given);
      const points = correct ? a.bet : -a.bet;
      p.score += points;
      return { id: p.id, ...a, correct, points };
    });
    this.phase = 'reveal';
  }

  next() {
    if (this.phase !== 'reveal') return;
    if (this.number >= this.total) this.phase = 'over';
    else this.nextQuestion();
  }

  // Spelarna med flest poäng. Blir det lika delar de på segern.
  winners() {
    const best = Math.max(...this.players.map((p) => p.score));
    return this.players.filter((p) => p.score === best);
  }

  standings() {
    return [...this.players].sort((a, b) => b.score - a.score || a.id - b.id);
  }

  // Ögonblicksbild som går att spara som JSON, så att matchen kan fortsätta om
  // appen stängs.
  snapshot() {
    return {
      v: SNAPSHOT_VERSION,
      players: this.players.map(({ alias, level, score }) => ({ alias, level, score })),
      categories: this.categories,
      total: this.total,
      number: this.number,
      first: this.first,
      phase: this.phase,
      puzzle: this.puzzle,
      twist: this.twist,
      views: this.views,
      order: this.order,
      turn: this.turn,
      answers: this.answers,
      results: this.results,
      bag: this.bag,
      lastCategory: this.lastCategory,
      seen: [...this.seen],
    };
  }

  // Återskapar en match från snapshot(). Returnerar null om den inte går att använda.
  static restore(snap, { world, rng = Math.random, rules = VOTE_RULES }) {
    if (!snap || snap.v !== SNAPSHOT_VERSION || !Array.isArray(snap.players) || snap.players.length < 2) return null;
    if (!PHASES.includes(snap.phase) || !snap.puzzle?.answer) return null;
    const n = snap.players.length;
    if (snap.order?.length !== n || snap.answers?.length !== n || snap.views?.length !== n) return null;
    if (snap.phase === 'reveal' && snap.results?.length !== n) return null;
    const v = new VoteGame({ players: snap.players, world, categories: snap.categories ?? [], questions: snap.total, rng, rules });
    snap.players.forEach((p, i) => (v.players[i].score = Number(p.score) || 0));
    for (const key of ['number', 'first', 'phase', 'puzzle', 'twist', 'views', 'order', 'turn', 'answers', 'results']) v[key] = snap[key];
    v.bag = (snap.bag ?? []).filter((c) => v.categories.includes(c));
    v.lastCategory = snap.lastCategory ?? null;
    v.seen = new Set(snap.seen ?? []);
    // Ett halvfärdigt svar visas inte för någon annan: mobilen ska till den som stod på tur.
    if (v.phase === 'answer') v.phase = 'handover';
    return v;
  }
}

// Rätt svar och så många felsvar som nivån ger, som index i kluringens
// ordning. null när kluringen inte har några alternativ att välja bland.
export function optionsFor(rng, puzzle, count) {
  const a = puzzle.answer;
  if (a.kind !== 'choice' && a.kind !== 'shapes') return null;
  const others = a.options.map((_, i) => i).filter((i) => i !== a.correct);
  return [a.correct, ...shuffle(rng, others).slice(0, count - 1)].sort((x, y) => x - y);
}
