// Skärmarna i Hemlig omröstning. Reglerna ligger i omrostning.js och
// kluringarna ritas med klur-view.js.
import { VoteGame, VOTE_RULES, QUESTION_COUNTS } from './omrostning.js';
import { LEVELS } from './game.js';
import { stageHtml, answerHtml, verdictHtml, startZoom, newInput, paintInput, answerClick, inputHint, inputGiven } from './klur-view.js';
import { shapeSvg } from './klur-map.js';
import { vibrate } from './audio.js';
import { esc } from './html.js';
import { read, write } from './lagring.js';
import * as icon from './icons.js';

// Matchen sparas per land, med landets tillägg (":usa") på nyckeln.
const MATCH_KEY = 'kluriga-kartan:omrostning';
const QUESTIONS_KEY = 'kluriga-kartan:antal-fragor';
// Spärr mot att någon i farten råkar trycka på nästa skärms knapp.
const HANDOVER_GUARD_MS = 500;

// Insatserna och vad de betyder.
const BETS = { 1: 'Gissar', 2: 'Tror det', 3: 'Säker!' };

const RULES_HTML = `
  <li>Alla får samma kluring. Mobilen går runt och var och en svarar i hemlighet.</li>
  <li>Svara och satsa ${VOTE_RULES.minBet}–${VOTE_RULES.maxBet} poäng på hur säker du är. Rätt ger insatsen, fel drar av den.</li>
  <li>När alla har svarat läggs mobilen i mitten och allas svar visas samtidigt.</li>
  <li>Ingen tidsgräns. Flest poäng efter sista frågan vinner.</li>
  <li>Kluringarna blir svårare mot slutet. Hur svåra de är beror på allas nivåer tillsammans.</li>
  <li>Barn får ${LEVELS.barn.options} svarsalternativ, Normal och Nörd ${LEVELS.normal.options}.</li>`;

const score = (n) => (n < 0 ? `−${-n}` : `${n}`);

export function createOmrostning({ app, country, getGeo, getWorld, audio, flash, startConfetti, soundToggle, toggleSound, keepAwake, setScreen, start, toHub }) {
  let vote = null; // pågående match, null = startskärmen
  let input = null; // brickorna eller ytorna på kartan som är valda men inte låsta
  let draft = null; // alternativet som är valt men inte låst
  let menu = false;
  let guardUntil = 0;
  const saved = read(QUESTIONS_KEY);
  let questions = QUESTION_COUNTS.includes(saved) ? saved : VOTE_RULES.questions;
  const matchKey = MATCH_KEY + (country?.store ?? '');

  const saveMatch = () => write(matchKey, vote ? vote.snapshot() : null);

  // ---------- Skärmar ----------

  const setup = () => ({
    title: 'Hemlig omröstning',
    tagline: 'Svara i smyg, satsa på hur säker du är och avslöja allt samtidigt!',
    icon: icon.ballot(88),
    rules: RULES_HTML,
    extra: `
      <section class="categories">
        <p class="section-title">Antal frågor</p>
        <div class="count-grid" role="radiogroup" aria-label="Antal frågor">
          ${QUESTION_COUNTS.map(
            (n) => `<button type="button" class="count ${n === questions ? 'on' : ''}" data-count="${n}"
              role="radio" aria-checked="${n === questions}">${n}</button>`,
          ).join('')}
        </div>
      </section>`,
    start: startMatch,
  });

  const cornerMenu = () => `
      <header class="topbar corner">
        <button type="button" class="pause" aria-label="Meny">${icon.pause()}</button>
      </header>`;

  function answerScreen() {
    const p = vote.puzzleFor();
    return `
      <section class="screen klur-play is-ask vote-answer" data-type="${p.type}">
        <header class="topbar">
          <span class="holder"><strong>${esc(vote.voter().alias)}</strong> svarar i hemlighet</span>
          <button type="button" class="pause" aria-label="Meny">${icon.pause()}</button>
        </header>
        <div class="klur-stage">${stageHtml(getGeo(), p, { twist: vote.twist, chip: vote.categories.length > 1 })}</div>
        <div class="klur-answer">${answerHtml(getGeo(), p, { lock: false })}</div>
        <section class="bets" aria-label="Insats">
          <p class="section-title">Hur säker är du? <span class="bet-hint"></span></p>
          <div class="bet-row">
            ${Object.entries(BETS)
              .map(([bet, label]) => `<button type="button" class="bet bet-${bet}" data-bet="${bet}" disabled><strong>${bet}</strong><span>${label}</span></button>`)
              .join('')}
          </div>
        </section>
      </section>`;
  }

  // Svaret som text, eller som en liten skugga när man valde bland skuggor.
  function givenHtml(given) {
    const a = vote.puzzle.answer;
    if (a.kind === 'shapes') {
      const o = a.options[given];
      return `<span class="vote-shape">${shapeSvg(getGeo().byId.get(o.id).rings, o)}</span><span>${esc(o.id)}</span>`;
    }
    if (a.kind === 'choice') return `<span>${esc(a.options[given])}</span>`;
    return `<span>${esc([].concat(given).join(', '))}</span>`;
  }

  function voteRow(r) {
    const p = vote.players[r.id];
    return `
      <li class="vote ${r.correct ? 'right' : 'miss'}">
        <span class="vote-name">${esc(p.alias)}</span>
        <span class="vote-choice">${givenHtml(r.given)}</span>
        <span class="vote-points">${r.points > 0 ? '+' : '−'}${Math.abs(r.points)}</span>
        <span class="vote-total">${score(p.score)} p</span>
      </li>`;
  }

  function revealScreen(chip) {
    const p = vote.puzzle;
    // Ställena på kartan som någon tryckte fel på ritas i facit.
    const given = p.answer.kind === 'map' || p.answer.kind === 'mapset' ? vote.results.flatMap((r) => (r.correct ? [] : r.given)) : null;
    return `
      <section class="screen center vote-reveal" data-type="${p.type}">
        ${cornerMenu()}
        ${chip}
        ${stageHtml(getGeo(), p, { revealed: true, chip: false })}
        ${verdictHtml(getGeo(), p, { right: true, verdict: 'Rätt svar', given })}
        <ul class="votes">${vote.results.map(voteRow).join('')}</ul>
        <button type="button" class="btn big next-question">${vote.number >= vote.total ? 'Se vinnaren!' : 'Nästa fråga'}</button>
      </section>`;
  }

  function renderVote() {
    const v = vote;
    const chip = `<p class="chip">Fråga ${v.number} av ${v.total}</p>`;
    let html;
    if (v.phase === 'handover') {
      const name = esc(v.voter().alias);
      html = `
        <section class="screen center handover">
          ${cornerMenu()}
          ${chip}
          <p class="hint">${v.answered() === 0 ? 'Först ut att svara' : `${v.answered()} av ${v.players.length} har svarat. Ge mobilen till`}</p>
          <p class="sticker giant">${name}</p>
          <button type="button" class="btn big show-question">Jag är ${name}, visa kluringen!</button>
          <p class="hint">Titta inte när någon annan svarar.</p>
        </section>`;
    } else if (v.phase === 'answer') {
      html = answerScreen();
    } else if (v.phase === 'ready') {
      html = `
        <section class="screen center">
          ${cornerMenu()}
          ${chip}
          <div class="bomb-idle">${icon.ballot(150)}</div>
          <p class="sticker lead"><strong>Alla har svarat!</strong></p>
          <p class="hint">Lägg mobilen i mitten så att alla ser.</p>
          <button type="button" class="btn big reveal-all">Visa svaren!</button>
        </section>`;
    } else if (v.phase === 'reveal') {
      html = revealScreen(chip);
    } else {
      const winners = v.winners();
      html = `
        <section class="screen center over">
          <button type="button" class="back corner">‹ Kluriga kartan</button>
          <canvas class="confetti"></canvas>
          <p class="chip">${winners.length > 1 ? 'Delad seger' : 'Vinnare'}</p>
          <div class="trophy">${icon.trophy(130)}</div>
          <p class="sticker giant">${winners.map((p) => esc(p.alias)).join(' & ')}</p>
          <ol class="scores">
            ${v
              .standings()
              .map((p) => `<li class="tile"><span class="tile-name">${esc(p.alias)}</span><strong>${score(p.score)} p</strong></li>`)
              .join('')}
          </ol>
          <button type="button" class="btn big rematch">Revansch</button>
          <button type="button" class="btn ghost edit">Ändra spelare</button>
        </section>`;
    }
    if (menu) {
      html += `
        <div class="overlay">
          <div class="dialog">
            <p class="sticker lead">Pausat</p>
            <button type="button" class="btn big resume">Fortsätt</button>
            ${soundToggle()}
            <button type="button" class="btn ghost quit">Avsluta match</button>
          </div>
        </div>`;
    }
    app.innerHTML = html;
    if (v.phase === 'answer') paintAnswer();
    if (v.phase === 'answer' || v.phase === 'reveal') startZoom(app, v.puzzle);
    if (v.phase === 'over') startConfetti(app.querySelector('.confetti'));
    setScreen(`vote-${v.phase}`, v.phase === 'over' ? 'vinnare' : null);
  }

  // Visar det valda svaret och låser upp insatserna när svaret är komplett,
  // utan att rita om kluringen.
  function paintAnswer() {
    const p = vote.puzzleFor();
    paintInput(getGeo(), app, p, input);
    app.querySelectorAll('.answer').forEach((b) => {
      const on = Number(b.dataset.i) === draft;
      b.classList.toggle('picked', on);
      b.setAttribute('aria-pressed', on);
    });
    const hint = draft === null ? inputHint(getGeo(), p, input) : null;
    app.querySelectorAll('.bet').forEach((b) => (b.disabled = hint !== null));
    app.querySelector('.bet-hint').textContent = hint ?? 'Satsa och lås';
  }

  function render() {
    if (vote) renderVote();
    else {
      start.render(setup());
      setScreen('vote-setup', 'meny');
    }
    saveMatch();
  }

  // ---------- Händelser ----------

  function click(ev) {
    const t = ev.target.closest('button');
    if (!vote) {
      if (!t || t.disabled) return;
      if (t.classList.contains('count')) {
        questions = Number(t.dataset.count);
        write(QUESTIONS_KEY, questions);
        render();
      } else start.click(t, setup());
      return;
    }
    audio.unlock();
    // En match som fortsätter efter att appen stängts har inte startat ljud och skärmlås än.
    audio.keepAlive();
    keepAwake();
    if (performance.now() < guardUntil) return;
    const v = vote;

    if (v.phase === 'answer' && !menu) {
      const hit = answerClick(getGeo(), app, v.puzzleFor(), input, ev);
      if (hit) {
        if (hit !== true) {
          draft = hit.given;
          vibrate(15);
        }
        paintAnswer();
        return;
      }
    }
    if (!t || t.disabled) return;

    if (t.classList.contains('sound')) {
      toggleSound();
      return;
    } else if (t.classList.contains('pause')) {
      menu = true;
    } else if (t.classList.contains('resume')) {
      menu = false;
    } else if (t.classList.contains('quit') || t.classList.contains('edit')) {
      endMatch();
      return;
    } else if (t.classList.contains('back')) {
      endMatch();
      toHub();
      return;
    } else if (t.classList.contains('show-question')) {
      v.show();
      draft = null;
      input = newInput(v.puzzle);
    } else if (t.classList.contains('bet')) {
      if (!v.vote(draft ?? inputGiven(v.puzzle, input), Number(t.dataset.bet))) return;
      draft = input = null;
      audio.correct();
      vibrate(60);
      flash('right', 'LÅST!');
      guardUntil = performance.now() + HANDOVER_GUARD_MS;
    } else if (t.classList.contains('reveal-all')) {
      v.reveal();
      audio.card();
      vibrate([60, 40, 60]);
    } else if (t.classList.contains('next-question')) {
      v.next();
      if (v.phase === 'over') vibrate([100, 50, 100, 50, 300]);
    } else if (t.classList.contains('rematch')) {
      v.newMatch();
    } else {
      return;
    }
    render();
    if (!t.matches('.pause, .resume')) window.scrollTo(0, 0);
  }

  function startMatch({ players, categories }) {
    audio.unlock();
    audio.keepAlive();
    keepAwake();
    vote = new VoteGame({ players, world: getWorld(), categories, questions });
    render();
    window.scrollTo(0, 0);
  }

  // Tillbaka till startskärmen, med spelarna kvar.
  function endMatch() {
    audio.endMatch();
    vote = null;
    draft = input = null;
    menu = false;
    render();
    window.scrollTo(0, 0);
  }

  return {
    render,
    click,
    // Från menyn: startskärmen.
    open: render,
    // Fortsätter en match som pågick när appen stängdes. true om det fanns en.
    restore() {
      try {
        vote = VoteGame.restore(read(matchKey), { world: getWorld() });
      } catch {
        vote = null;
      }
      return !!vote;
    },
    // Bakåt ska inte avsluta matchen av misstag: visa menyn i stället. Från
    // vinnaren och startskärmen går bakåt till Kluriga kartans meny (false).
    back() {
      if (!vote) return false;
      if (vote.phase === 'over') {
        endMatch();
        return false;
      }
      menu = true;
      render();
      return true;
    },
    sleep() {
      if (vote) saveMatch();
    },
    busy: () => !!vote,
  };
}
