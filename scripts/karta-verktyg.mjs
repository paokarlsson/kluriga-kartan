// Gemensamma verktyg för kartgeneratorerna (usa-karta.mjs, italien-karta.mjs):
// projicering till punktlistor, ytor, avstånd, förenkling, kartdatans
// textformat, ytans mittpunkt, färgläggning och ihopsättning av linjer.
import { createRequire } from 'node:module';

const require = createRequire(process.cwd() + '/');
const d3 = require('d3-geo');

// En geometri genom en projektion → lista av delbanor (punktlistor).
export function rings(geom, proj, clip = null) {
  const p = clip ? proj.clipExtent(clip) : proj.clipExtent(null);
  const out = [];
  let cur = null;
  const ctx = {
    moveTo(x, y) {
      cur = [[x, y]];
      out.push(cur);
    },
    lineTo(x, y) {
      cur.push([x, y]);
    },
    closePath() {
      cur.closed = true;
    },
    arc() {},
  };
  d3.geoPath(p, ctx)(geom);
  return out;
}

export const ringArea = (r) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(s) / 2;
};

export function inRing([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const inRings = (pt, rs) => rs.reduce((a, r) => (inRing(pt, r) ? !a : a), false);

export function distSeg([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function distRings(pt, rs) {
  let best = Infinity;
  for (const r of rs) {
    const n = r.length;
    const last = r.closed ? n : n - 1;
    for (let i = 0; i < last; i++) best = Math.min(best, distSeg(pt, r[i], r[(i + 1) % n]));
  }
  return best;
}

// Douglas–Peucker för linjer (floderna).
export function simplifyLine(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distSeg(pts[i], pts[a], pts[b]);
      if (d > best) {
        best = d;
        at = i;
      }
    }
    if (best > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// ---------- Text i kartdatans format ----------

const r1 = (v) => Math.round(v * 10) / 10;
const num = (v) => {
  const s = String(r1(v));
  return s.replace(/^(-?)0\./, '$1.');
};
// Banor som "M x y l dx dy … z" med en decimal, förskjutna med (ox, oy).
export function encoder(ox, oy) {
  function encode(rs) {
    let o = '';
    for (const r of rs) {
      const pts = r.map(([x, y]) => [r1(x + ox), r1(y + oy)]);
      const parts = [num(pts[0][0]), num(pts[0][1])];
      const rel = [];
      for (let i = 1; i < pts.length; i++) {
        const dx = r1(pts[i][0] - pts[i - 1][0]);
        const dy = r1(pts[i][1] - pts[i - 1][1]);
        if (dx === 0 && dy === 0) continue;
        rel.push(num(dx), num(dy));
      }
      let s = 'M' + parts.join(' ');
      if (rel.length) s += 'l' + rel.join(' ');
      if (r.closed) s += 'z';
      o += s;
    }
    return o.replace(/ -/g, '-');
  }
  const pt = ([x, y]) => [r1(x + ox), r1(y + oy)];
  return { encode, pt };
}

// Ytans "mittpunkt": den punkt i den största delen som ligger längst från kanten.
export function poleOf(rs) {
  const main = rs.reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a));
  const xs = main.map((p) => p[0]);
  const ys = main.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = null;
  let bestD = -1;
  for (let round = 0; round < 4; round++) {
    const n = 30;
    for (let a = 0; a <= n; a++) {
      for (let b = 0; b <= n; b++) {
        const p = [x0 + ((x1 - x0) * a) / n, y0 + ((y1 - y0) * b) / n];
        if (!inRing(p, main)) continue;
        const d = distRings(p, [main]);
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    const w = (x1 - x0) / 6;
    const h = (y1 - y0) / 6;
    [x0, x1, y0, y1] = [best[0] - w, best[0] + w, best[1] - h, best[1] + h];
  }
  return best;
}

// Fem färger, grannar aldrig lika (DSatur).
export function colorize(list) {
  const color = new Map();
  const left = [...list];
  while (left.length) {
    left.sort((a, b) => {
      const sat = (s) => new Set(s.neighbors.map((n) => color.get(n)).filter((c) => c !== undefined)).size;
      return sat(b) - sat(a) || b.neighbors.length - a.neighbors.length;
    });
    const s = left.shift();
    const used = new Set(s.neighbors.map((n) => color.get(n)));
    let c = 0;
    while (used.has(c)) c++;
    if (c > 4) throw new Error('fler än fem färger');
    color.set(s.id, c);
  }
  return color;
}

// Ihopsättning: delbanor som möts slås ihop till längre linjer.
export function joinLines(lines) {
  const ls = lines.map((l) => [...l]);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.8;
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < ls.length; i++) {
      for (let j = 0; j < ls.length; j++) {
        if (i === j) continue;
        const a = ls[i];
        const b = ls[j];
        if (near(a[a.length - 1], b[0])) ls[i] = [...a, ...b.slice(1)];
        else if (near(a[a.length - 1], b[b.length - 1])) ls[i] = [...a, ...[...b].reverse().slice(1)];
        else if (near(a[0], b[b.length - 1])) ls[i] = [...b, ...a.slice(1)];
        else continue;
        ls.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return ls.sort((a, b) => b.length - a.length);
}

export const lineLen = (l) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0);

export function simplifyRing(r, tol) {
  const s = simplifyLine([...r, r[0]], tol).slice(0, -1);
  s.closed = true;
  return s;
}
export const rect = ([[x0, y0], [x1, y1]]) => Object.assign([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true });
