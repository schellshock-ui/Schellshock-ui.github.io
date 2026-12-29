// The test hill. Downhill is +z. Everything about its shape lives here, so the graphics and the physics always agree.
export const W = 512, L = 1664, X0 = -256;      // metres, one height sample per metre
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10); return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), a), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), a), b) * 2 - 1; }
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// the groomed run wanders down the left side
export const pisteX = (z) => -72 + 34 * Math.sin(z * 0.0062) + 14 * Math.sin(z * 0.0131 + 1.3), pisteHalf = (z) => 19 + 5 * Math.sin(z * 0.009 + 0.6);
// how steep the hill is as you go down, in degrees
const PROF = [[0, 2], [26, 5], [60, 13], [170, 15], [300, 19], [420, 17], [500, 27], [610, 31], [690, 20], [780, 15], [900, 22], [1050, 27], [1180, 20], [1330, 13], [1470, 7], [1560, 1], [1664, -5]];
const slopeAt = (z) => { let i = 0; while (i < PROF.length - 2 && z > PROF[i + 1][0]) i++; const [a, p] = PROF[i], [b, q] = PROF[i + 1]; return lerp(p, q, smooth(a, b, z)); };
const prof = new Float32Array(L + 2); { let y = 0; for (let z = 0; z < L + 2; z++) { prof[z] = y; y -= Math.tan(slopeAt(z) * Math.PI / 180); } } const profAt = (z) => { const i = clamp(z, 0, L), k = Math.floor(i); return lerp(prof[k], prof[k + 1], i - k); };
export const CLIFF = { z: 742, x: 96, w: 44, h: 5.2 };
export function groomAt(x, z) { return 1 - smooth(pisteHalf(z) - 1.2, pisteHalf(z) + 1.6, Math.abs(x - pisteX(z))); }
function shape(x, z) {
  const d = Math.abs(x - pisteX(z)), off = smooth(pisteHalf(z) - 3, pisteHalf(z) + 26, d); let y = profAt(z);
  y += vnoise(x * 0.0072 + 3.1, z * 0.0062) * 7.5 * (0.25 + 0.75 * off); y += vnoise(x * 0.021 + 9, z * 0.019 + 4) * 2.3 * (0.10 + 0.90 * off); y += vnoise(x * 0.066, z * 0.058 + 7) * 0.62 * off;
  const pil = vnoise(x * 0.16 + 5, z * 0.15) ; y += Math.max(0, pil) * 0.55 * off * smooth(-0.1, 0.5, vnoise(x * 0.012 + 40, z * 0.012));      // pillows and drifts
  y += 0.55 * smooth(0, 2.4, d - pisteHalf(z)) * (1 - smooth(4, 12, d - pisteHalf(z)));      // the edge the groomer leaves
  for (const [rz, h] of [[372, 1.5], [858, 1.9], [1120, 1.7]]) { const q = (z - rz + 0.05 * (x - pisteX(z))) / 9; if (q > -2.5 && q < 3) y += h * Math.exp(-q * q * (q > 0 ? 2.6 : 0.8)) * (1 - smooth(9, 20, Math.abs(x - pisteX(z) - 5))); }      // rollers to pop off
  { const c = CLIFF, k = Math.exp(-(((x - c.x) / c.w) ** 4)), e = c.z + 5 * Math.sin(x * 0.07) + 2.2 * Math.sin(x * 0.23); y += c.h * k * (1 - smooth(e - 0.8, e + 1.6, z)) * smooth(e - 75, e - 14, z); y -= 1.6 * k * smooth(e, e + 4, z) * (1 - smooth(e + 8, e + 40, z)); }
  const s = Math.max(0, Math.abs(x) - 176); y += s * s * 0.0085; return y;
}
export class Terrain {
  constructor() { const n = (W + 1) * (L + 1); this.h = new Float32Array(n); for (let z = 0; z <= L; z++) for (let x = 0; x <= W; x++) this.h[z * (W + 1) + x] = shape(x + X0, z); this.trees = []; this.rocks = []; this._plant(); }
  // smooth height between samples (quadratic B-spline would soften it, bilinear matches what is drawn)
  height(x, z) { const fx = clamp(x - X0, 0, W - 0.001), fz = clamp(z, 0, L - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (W + 1) + i, h = this.h; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + W + 1] * (1 - u) + h[k + W + 2] * u) * v; }
  grad(x, z, e = 0.9) { return [(this.height(x + e, z) - this.height(x - e, z)) / (2 * e), (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)]; }
  // what is under your skis: groomed 0..1, and how deep the loose snow is
  surf(x, z) { const g = groomAt(x, z); const n = vnoise(x * 0.03 + 11, z * 0.03); return { g, depth: (1 - g) * (0.42 + 0.14 * n) + g * 0.012, ice: g * smooth(0.25, 0.7, vnoise(x * 0.055 + 80, z * 0.03 + 7)) * smooth(18, 28, Math.atan(Math.hypot(...this.grad(x, z, 4))) * 57.3) }; }
  _plant() {
    const R = rng(77), cell = new Map(), ok = (x, z, r) => { const cx = Math.floor(x / 4), cz = Math.floor(z / 4); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const c = cell.get((cx + i) * 4096 + cz + j); if (c) for (const t of c) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) return false; } return true; };
    for (let n = 0; n < 60000 && this.trees.length < 3600; n++) { const x = -250 + 500 * R(), z = 20 + 1610 * R(), d = Math.abs(x - pisteX(z)) - pisteHalf(z); if (d < 5) continue; let dens = 0; dens = Math.max(dens, smooth(168, 195, Math.abs(x)));      // thick woods along both sides
      dens = Math.max(dens, smooth(4, 12, d) * (1 - smooth(16, 30, d)) * smooth(0.0, 0.5, vnoise(z * 0.011, 3 + Math.sign(x - pisteX(z))) + 0.25) * 0.8);      // a broken line beside the run
      const glade = smooth(40, 62, x) * (1 - smooth(150, 172, x)) * Math.max(smooth(170, 215, z) * (1 - smooth(430, 480, z)), smooth(860, 910, z) * (1 - smooth(1250, 1310, z))); dens = Math.max(dens, glade * (0.34 + 0.3 * vnoise(x * 0.03, z * 0.02)));      // the tree run: spaced so there is always a line through
      dens = Math.max(dens, 0.10 * smooth(0.45, 0.8, vnoise(x * 0.02 + 30, z * 0.02))); if (Math.abs(x - CLIFF.x) < 60 && z > CLIFF.z - 26 && z < CLIFF.z + 60) dens *= 0.05; if (z < 60) dens *= smooth(110, 160, Math.abs(x)); if (R() > dens) continue; const edge = Math.abs(x) > 168, H = (edge ? 11 : 8) + 9 * R() * R() + 2.5 * R(), young = R() < 0.16; const h = young ? 2.2 + 3 * R() : H, r = edge ? 1.5 + R() : young ? 1.2 : 2.5 + 1.1 * R(); if (!ok(x, z, r)) continue; const t = { x, z, y: this.height(x, z), h, r, k: young ? 5 : (R() * 5) | 0, s: 0.86 + 0.3 * R(), i: this.trees.length }; this.trees.push(t); const key = Math.floor(x / 4) * 4096 + Math.floor(z / 4); if (!cell.has(key)) cell.set(key, []); cell.get(key).push(t); }
    this.cell = cell; for (let i = 0; i < 46; i++) { const c = CLIFF, x = c.x + (R() * 2 - 1) * c.w * 1.02, z = c.z + 5 * Math.sin(x * 0.07) + 2.2 * Math.sin(x * 0.23) + 0.5 + R() * 1.0; this.rocks.push({ x, z, y: this.height(x, z) - 0.2, s: 0.9 + R() * 1.7, a: R() * 6.28, b: R() }); }
    for (let i = 0; i < 26; i++) { const x = 10 + 150 * R(), z = 500 + 700 * R(); if (Math.abs(x - pisteX(z)) < 40) continue; this.rocks.push({ x, z, y: this.height(x, z) - 0.35, s: 0.6 + R() * 1.1, a: R() * 6.28, b: R(), solo: 1 }); }
  }
  near(x, z, f) { const cx = Math.floor(x / 4), cz = Math.floor(z / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.cell.get((cx + i) * 4096 + cz + j); if (c) for (const t of c) f(t); } }
}
