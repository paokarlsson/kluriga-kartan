// Länderna i Kluriga kartan och vilket som är valt. Flaggorna i menyn byter
// land: en annan karta, andra kluringar och egna sparade pluggkort.
import { SVERIGE } from './klur-data.js';
import { USA } from './usa-data.js';
import { ITALIEN } from './italien-data.js';

export const COUNTRIES = [SVERIGE, USA, ITALIEN];

const KEY = 'kluriga-kartan:land';

export const countryById = (id) => COUNTRIES.find((c) => c.id === id) ?? SVERIGE;

export function savedCountry() {
  try {
    return countryById(localStorage.getItem(KEY));
  } catch {
    return SVERIGE;
  }
}

export function saveCountry(c) {
  try {
    localStorage.setItem(KEY, c.id);
  } catch {
    // Inte viktigt om det inte går att spara.
  }
}

// Flaggorna, ritade i 3:2. USA:s flagga är förenklad: 13 ränder och 28 stjärnor.
const STRIPES = Array.from({ length: 7 }, (_, i) => `<rect y="${((i * 40) / 13).toFixed(2)}" width="30" height="1.54" fill="#b22234"/>`).join('');
const STARS = [0, 1, 2, 3, 4]
  .flatMap((r) => (r % 2 ? [2, 4, 6, 8, 10] : [1, 3, 5, 7, 9, 11]).map((x) => `<circle cx="${x}" cy="${1.3 + r * 2}" r="0.55" fill="#ffffff"/>`))
  .join('');

const FLAGS = {
  se: `<rect width="30" height="20" fill="#006aa7"/><rect x="9" width="4" height="20" fill="#fecc00"/><rect y="8" width="30" height="4" fill="#fecc00"/>`,
  us: `<rect width="30" height="20" fill="#ffffff"/>${STRIPES}<rect width="12" height="10.77" fill="#3c3b6e"/>${STARS}`,
  it: `<rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#ffffff"/><rect x="20" width="10" height="20" fill="#ce2b37"/>`,
};

export const flagSvg = (c, w = 42) =>
  `<svg class="flag" width="${w}" height="${(w * 2) / 3}" viewBox="0 0 30 20" aria-hidden="true">${FLAGS[c.id]}</svg>`;
