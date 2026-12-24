// Kluriga kartan: menyn. Passa kartan, Hemlig omröstning, Pluggkorten och Tyck
// till har egna filer och ritar sig själva i #app. main.js står för ljudet, blinkningarna,
// konfettin och bakåtknappen. Flaggorna överst i menyn väljer land: Sverige
// eller USA, med var sin karta, egna kluringar och egna pluggkort.
import { buildGeo } from './klur-map.js';
import { buildWorld } from './klur-puzzles.js';
import { createKort, stackIcon } from './kort-spel.js';
import { createPassa } from './passa.js';
import { createOmrostning } from './omrostning-spel.js';
import { createStart } from './start.js';
import { createTyck, hubButton as tyckButton } from './tyck.js';
import { COUNTRIES, savedCountry, saveCountry, countryById, flagSvg } from './lander.js';
import { esc } from './html.js';
import * as icon from './icons.js';

export function createKlur({ app, audio, flash, startConfetti, soundToggle, toggleSound, keepAwake, changed }) {
  let country = savedCountry();
  let geo = null;
  let world = null;
  let loading = false;
  let failed = false;
  let screen = 'hub'; // 'hub' | 'kort' | 'passa' | 'vote' | 'tyck'
  // Kartorna som redan har laddats, så att det går fort att byta tillbaka.
  const loaded = new Map();

  function setScreen(name, music) {
    document.body.dataset.screen = name;
    audio.setMusic(music);
  }

  const toHub = () => {
    screen = 'hub';
    render();
    window.scrollTo(0, 0);
  };

  // Startskärmen med spelarna är gemensam för sällskapsspelen.
  const start = createStart({ app, getGeo: () => geo, soundToggle, toggleSound, toHub });

  // Pluggkorten och sällskapsspelen byggs på nytt för varje land, eftersom de
  // sparar sina kort och sin match per land.
  const makeKort = () =>
    createKort({
      app,
      country,
      getGeo: () => geo,
      getWorld: () => world,
      audio,
      flash,
      startConfetti,
      setScreen,
      toHub,
    });

  // Sällskapsspelen, med namnet på sin skärm.
  const makeParty = () => {
    const deps = {
      app,
      country,
      getGeo: () => geo,
      getWorld: () => world,
      audio,
      flash,
      startConfetti,
      soundToggle,
      toggleSound,
      keepAwake,
      setScreen,
      start,
      toHub,
    };
    return { passa: createPassa(deps), vote: createOmrostning(deps) };
  };

  let kort = makeKort();
  let party = makeParty();

  const tyck = createTyck({ app, startConfetti, setScreen, toHub });

  async function loadData() {
    if (loading) return;
    loading = true;
    const c = country;
    try {
      if (!loaded.has(c.id)) {
        const g = buildGeo(await (await fetch(c.data)).json(), c);
        loaded.set(c.id, { geo: g, world: buildWorld(g) });
      }
      ({ geo, world } = loaded.get(c.id));
    } catch {
      failed = true;
    }
    loading = false;
    // Någon hann byta land medan kartan laddades: ladda det nya i stället.
    if (c !== country) {
      geo = null;
      world = null;
      failed = false;
      render();
      return;
    }
    // En match som pågick när appen stängdes fortsätter där den var.
    if (world) screen = Object.keys(party).find((id) => party[id].restore()) ?? screen;
    render();
    changed?.();
  }

  // Byter land från flaggorna i menyn.
  function setCountry(c) {
    if (c === country) return;
    country = c;
    saveCountry(c);
    geo = null;
    world = null;
    failed = false;
    kort = makeKort();
    party = makeParty();
    render();
  }

  // ---------- Menyn ----------

  function render() {
    if (!geo) {
      app.innerHTML = failed
        ? `<section class="screen center"><p class="lead">Kunde inte ladda kartan.</p>
           <button type="button" class="btn big" data-act="retry">Försök igen</button></section>`
        : '<p class="loading">Laddar kartan …</p>';
      setScreen('klur-hub', 'meny');
      if (!failed) loadData();
      return;
    }
    if (screen === 'kort') return kort.render();
    if (party[screen]) return party[screen].render();
    if (screen === 'tyck') return tyck.render();
    renderHub();
  }

  function kortTag() {
    const s = kort.status();
    if (!s.started) return `${s.total} kort att lära`;
    if (s.known >= s.total && !s.due) return `Du kan alla ${s.total} kort!`;
    return `Du kan ${s.known} av ${s.total}${s.due ? ` · ${s.due} på tur` : ''}`;
  }

  function renderHub() {
    app.innerHTML = `
      <section class="screen klur-hub">
        <header class="logo">
          <span class="logo-icon">${icon.map(84)}</span>
          <h1>Kluriga kartan</h1>
          <p class="tagline">${esc(country.hub.tagline)}</p>
        </header>
        <div class="flags" role="radiogroup" aria-label="Välj land">
          ${COUNTRIES.map(
            (c) => `<button type="button" class="flag-btn ${c === country ? 'on' : ''}" data-act="land" data-land="${c.id}"
              role="radio" aria-checked="${c === country}">${flagSvg(c)}<span>${esc(c.name)}</span></button>`,
          ).join('')}
        </div>
        <button type="button" class="game-card klur-card passa" data-act="passa">
          <span class="game-icon">${icon.bomb(76)}</span>
          <span class="game-text">
            <span class="game-title">Passa kartan</span>
            <span class="game-desc">Lös kluringen och skicka bomben vidare innan den smäller.</span>
            <span class="game-tag">Sällskapsspel för 2–8</span>
          </span>
        </button>
        <button type="button" class="game-card klur-card vote-card" data-act="vote">
          <span class="game-icon">${icon.ballot(76)}</span>
          <span class="game-text">
            <span class="game-title">Hemlig omröstning</span>
            <span class="game-desc">Alla svarar i smyg på samma kluring och satsar 1–3 poäng. Sedan visas allas svar.</span>
            <span class="game-tag">Lugnt och taktiskt för 2–8</span>
          </span>
        </button>
        <h2 class="section-title klur-h">Plugga själv</h2>
        <button type="button" class="game-card klur-card kort" data-act="kort">
          <span class="game-icon">${stackIcon(76)}</span>
          <span class="game-text">
            <span class="game-title">Pluggkort</span>
            <span class="game-desc">${esc(country.hub.kort)}</span>
            <span class="game-tag">${esc(kortTag())}</span>
          </span>
        </button>
        ${soundToggle()}
        ${tyckButton()}
        <details class="credits">
          <summary>Källor och licenser</summary>
          <p>${esc(geo.attribution)}. ${esc(country.hub.simplified)}
          Musik skapad med Suno. Typsnitt: Lilita One och Nunito (SIL Open Font License).</p>
        </details>
      </section>`;
    setScreen('klur-hub', 'meny');
  }

  function openParty(id) {
    screen = id;
    party[id].open();
    window.scrollTo(0, 0);
  }

  const actions = {
    retry() {
      failed = false;
      render();
    },
    land(t) {
      setCountry(countryById(t.dataset.land));
    },
    kort() {
      screen = 'kort';
      kort.open();
      window.scrollTo(0, 0);
    },
    passa: () => openParty('passa'),
    vote: () => openParty('vote'),
    tyck() {
      screen = 'tyck';
      tyck.open();
    },
  };

  app.addEventListener('click', (ev) => {
    if (!ev.target.isConnected) return;
    if (party[screen]) return party[screen].click(ev);
    if (screen === 'tyck') return tyck.click(ev);
    if (screen === 'kort') return kort.click(ev);
    const t = ev.target.closest('button');
    if (!t || t.disabled) return;
    if (t.classList.contains('sound')) return toggleSound();
    actions[t.dataset.act]?.(t);
  });

  return {
    render,
    // Bakåt i webbläsaren. true = hanterat här, false = redan i menyn.
    back() {
      if (party[screen]?.back()) return true;
      if (screen === 'kort' && kort.back()) return true;
      if (screen === 'hub' || !geo) return false;
      if (screen === 'kort') kort.stop();
      if (screen === 'tyck') tyck.stop();
      screen = 'hub';
      render();
      return true;
    },
    // Mitt i en omgång? Då ska sidan inte laddas om för en uppdatering.
    busy: () => (screen === 'kort' && kort.busy()) || !!party[screen]?.busy(),
    // I menyn? Då går bakåt ut ur appen.
    home: () => screen === 'hub' || !geo,
    // Appen göms eller stängs: en pågående match pausas och sparas.
    sleep: () => Object.values(party).forEach((g) => g.sleep()),
  };
}
