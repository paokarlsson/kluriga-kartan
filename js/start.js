// Startskärmen som sällskapsspelen delar: spelarna, deras nivåer och vilka
// sorters kluringar som är med. Spelarna och sorterna är desamma i båda spelen.
import { LEVELS, levelForAge } from './game.js';
import { TYPE_IDS } from './klur-puzzles.js';
import { typeMeta } from './klur-view.js';
import { esc } from './html.js';
import { read, write } from './lagring.js';
import * as icon from './icons.js';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const PLAYERS_KEY = 'kluriga-kartan:spelare';
const CATEGORY_KEY = 'kluriga-kartan:sorter';

const newPlayer = () => ({ alias: '', age: '', level: 'normal', manual: false });

function loadPlayers() {
  const saved = read(PLAYERS_KEY);
  if (Array.isArray(saved) && saved.length >= MIN_PLAYERS) {
    return saved.slice(0, MAX_PLAYERS).map((p) => ({ ...newPlayer(), ...p, level: p?.level in LEVELS ? p.level : 'normal' }));
  }
  return [newPlayer(), newPlayer()];
}

// Från början är alla sorter ikryssade. Valet sparas som { on, known }, så att
// sorter som har kommit till sedan dess också är ikryssade. Förr sparades
// bara listan, och då fanns inte sorterna i ADDED.
const ADDED = ['vatten', 'landsdelar', 'orter'];

function loadCategories() {
  const saved = read(CATEGORY_KEY);
  const on = Array.isArray(saved) ? saved : saved?.on;
  if (!Array.isArray(on)) return [...TYPE_IDS];
  const known = Array.isArray(saved) ? TYPE_IDS.filter((id) => !ADDED.includes(id)) : (saved.known ?? []);
  const valid = TYPE_IDS.filter((id) => on.includes(id) || !known.includes(id));
  return valid.length ? valid : [...TYPE_IDS];
}

// En sort att kryssa i.
export function catButton(geo, id, on, extra = '') {
  const t = typeMeta(id, geo);
  return `<button type="button" class="cat ${extra} ${on ? 'on' : ''}" style="--cat:${t.color}"
      data-cat="${id}" aria-pressed="${on}">${esc(t.soft ?? t.title)}</button>`;
}

export function createStart({ app, getGeo, soundToggle, toggleSound, toHub }) {
  let players = loadPlayers();
  let categories = loadCategories();

  const canStart = () => players.every((p) => p.alias.trim().length > 0);

  // game: { title, tagline, icon, rules, extra, start } där icon, rules och
  // extra är html. extra är spelets egna val, under sorterna.
  function render(game) {
    const all = categories.length === TYPE_IDS.length;
    app.innerHTML = `
      <section class="screen setup">
        <button type="button" class="back">‹ Kluriga kartan</button>
        <header class="logo">
          <div class="logo-bomb">${game.icon}</div>
          <h1>${esc(game.title)}</h1>
          <p class="tagline">${esc(game.tagline)}</p>
        </header>
        <ol class="players">
          ${players
            .map(
              (p, i) => `
            <li class="player-row" data-i="${i}">
              <input class="alias" type="text" placeholder="Spelare ${i + 1}" maxlength="14"
                value="${esc(p.alias)}" autocomplete="off" enterkeyhint="next" aria-label="Alias">
              <input class="age" type="number" inputmode="numeric" placeholder="Ålder" min="1" max="120"
                value="${esc(p.age)}" aria-label="Ålder">
              <div class="levels" role="radiogroup" aria-label="Nivå">
                ${Object.entries(LEVELS)
                  .map(
                    ([key, l]) =>
                      `<button type="button" class="level ${p.level === key ? 'on' : ''}" data-level="${key}"
                        role="radio" aria-checked="${p.level === key}">${l.label}</button>`,
                  )
                  .join('')}
              </div>
              ${players.length > MIN_PLAYERS ? `<button type="button" class="remove" aria-label="Ta bort spelare">${icon.close()}</button>` : ''}
            </li>`,
            )
            .join('')}
        </ol>
        ${players.length < MAX_PLAYERS ? '<button type="button" class="btn ghost add">+ Lägg till spelare</button>' : ''}
        <section class="categories">
          <div class="section-row">
            <p class="section-title">Kluringar <span>blandas fråga för fråga</span></p>
            <button type="button" class="mini all-cats">${all ? 'Rensa' : 'Alla'}</button>
          </div>
          <div class="category-grid">
            ${TYPE_IDS.map((id) => catButton(getGeo(), id, categories.includes(id))).join('')}
          </div>
        </section>
        ${game.extra ?? ''}
        <button type="button" class="btn big start" ${canStart() ? '' : 'disabled'}>Starta match</button>
        ${soundToggle()}
        <details class="rules">
          <summary>Så spelar man</summary>
          <ul>${game.rules}</ul>
        </details>
      </section>`;
  }

  app.addEventListener('input', (ev) => {
    const row = ev.target.closest('.player-row');
    if (!row) return;
    const p = players[Number(row.dataset.i)];
    if (ev.target.classList.contains('alias')) p.alias = ev.target.value;
    if (ev.target.classList.contains('age')) {
      p.age = ev.target.value;
      if (!p.manual) {
        p.level = levelForAge(parseInt(p.age, 10));
        row.querySelectorAll('.level').forEach((b) => {
          b.classList.toggle('on', b.dataset.level === p.level);
          b.setAttribute('aria-checked', b.dataset.level === p.level);
        });
      }
    }
    write(PLAYERS_KEY, players);
    const start = app.querySelector('.start');
    if (start) start.disabled = !canStart();
  });

  // Tar hand om ett tryck på startskärmen. game är samma som till render().
  function click(t, game) {
    const row = t.closest('.player-row');
    if (t.classList.contains('back')) return toHub();
    if (t.classList.contains('sound')) return toggleSound();
    if (t.classList.contains('start')) {
      return game.start({ players: players.map((p) => ({ alias: p.alias.trim(), level: p.level })), categories });
    }
    if (t.classList.contains('cat')) {
      // Minst en sort måste vara ikryssad.
      const id = t.dataset.cat;
      if (!categories.includes(id)) categories = TYPE_IDS.filter((c) => c === id || categories.includes(c));
      else if (categories.length > 1) categories = categories.filter((c) => c !== id);
    } else if (t.classList.contains('all-cats')) {
      // Alla, eller bara den första så att det går fort att välja några få.
      categories = categories.length === TYPE_IDS.length ? [TYPE_IDS[0]] : [...TYPE_IDS];
    } else if (t.classList.contains('level')) {
      const p = players[Number(row.dataset.i)];
      p.level = t.dataset.level;
      p.manual = true;
    } else if (t.classList.contains('remove')) {
      players.splice(Number(row.dataset.i), 1);
    } else if (t.classList.contains('add')) {
      players.push(newPlayer());
    } else {
      return;
    }
    write(PLAYERS_KEY, players);
    write(CATEGORY_KEY, { on: categories, known: TYPE_IDS });
    render(game);
    if (t.classList.contains('add')) app.querySelectorAll('.alias')[players.length - 1].focus();
  }

  return { render, click };
}
