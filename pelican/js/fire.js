import { SIZE, HALF, clamp, lerp, smooth, lakeD, FIRE0, rng } from './land.js';
// A fire that spreads the way real ones do: fastest with the wind and uphill, slower on the sides, slowest backing into the wind, and it throws embers ahead of itself.
export const G = 256, C = SIZE / G;      // 24 m squares
export class Fire {
  constructor(land, seed = 1) {
    this.land = land; this.R = rng(seed); const n = G * G; this.fuel = new Float32Array(n); this.burn = new Float32Array(n); this.hot = new Float32Array(n); this.wet = new Float32Array(n); this.ash = new Float32Array(n); this.y = new Float32Array(n); this.pre = new Float32Array(n); this.on = []; this.tex = new Uint8Array(n * 4); this.dirty = true; this.wind = { x: -0.62, z: 0.785, v: 9 }; this.t = 0; this.acc = 0; this.burned = 0; this.out = 0; this.spots = []; this.heat = new Float32Array(64 * 64); this.homesAt = new Map();
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = this.X(i), z = this.X(j), k = j * G + i, f = land.cov(x, z), g = land.cov(x, z, 1), rd = land.cov(x, z, 2); this.y[k] = land.height(x, z); this.fuel[k] = lakeD(x, z) < 12 ? 0 : clamp(0.16 * g + 0.95 * f) * (1 - 0.75 * rd); }
    for (const h of land.homes) { const k = this.at(h.x, h.z); h.cell = k; this.fuel[k] = Math.max(this.fuel[k], 0.34); if (!this.homesAt.has(k)) this.homesAt.set(k, []); this.homesAt.get(k).push(h); }
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a * a + b * b < 5) this.light(this.at(FIRE0.x + a * C, FIRE0.z + b * C)); for (let i = 0; i < 700; i++) this.tick(0.1);
  }
  X(i) { return (i + 0.5) * C - HALF; }
  at(x, z) { const i = Math.floor((x + HALF) / C), j = Math.floor((z + HALF) / C); return i < 1 || j < 1 || i > G - 2 || j > G - 2 ? -1 : j * G + i; }
  light(k) { if (k < 0 || this.burn[k] > 0 || this.ash[k] > 0 || this.fuel[k] < 0.05 || this.wet[k] > 0.45) return false; this.burn[k] = 0.001; this.on.push(k); return true; }
  step(dt) { this.acc += dt; let n = 0; while (this.acc >= 0.1 && n++ < 4) { this.acc -= 0.1; this.tick(0.1); } if (n >= 4) this.acc = 0; }
  tick(dt) {
    this.t += dt; const W = this.wind, gust = 1 + 0.28 * Math.sin(this.t * 0.11) + 0.16 * Math.sin(this.t * 0.37 + 2), wv = W.v * gust, live = []; this.gust = gust; this.dirty = true;
    for (const k of this.on) {
      const f = this.fuel[k], life = 26 + 62 * f; let b = this.burn[k] += dt / life; const peak = Math.min(1, b * 9) * (b > 0.55 ? 1 - (b - 0.55) / 0.45 : 1), I = peak * (0.25 + 0.75 * f); this.hot[k] = I; this.ash[k] = Math.max(this.ash[k], clamp(b * 2.2)); this.wet[k] = Math.max(0, this.wet[k] - dt * 0.045 * I);
      if (b >= 1) { this.hot[k] = 0; this.burn[k] = -1; this.burned++; continue; } live.push(k); const hs = this.homesAt.get(k); if (hs) for (const h of hs) if (!h.lost) { h.hp -= dt * I * 0.075; if (h.hp <= 0) h.lost = true; } if (I < 0.08) continue; const i = k % G, j = (k / G) | 0;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { if (!a && !c) continue; const q = k + c * G + a, ff = this.fuel[q]; if (ff < 0.05 || this.burn[q] !== 0) continue; const d = Math.hypot(a, c), al = (a * W.x + c * W.z) / d, sl = (this.y[q] - this.y[k]) / (d * C), up = Math.exp(clamp(sl, -0.7, 0.9) * 2.1), wf = Math.exp(al * wv * 0.135) * (0.42 + 0.58 * clamp(wv / 9)); const ros = 0.74 * (0.35 + 0.65 * ff) * wf * up * (0.4 + 0.6 * I); this.pre[q] += dt * ros / (d * C) * Math.exp(-this.wet[q] * 4.2); if (this.pre[q] > 0.75 + 0.5 * this.R()) this.light(q); }
      // embers
      if (I > 0.55 && this.R() < dt * 0.0011 * (wv / 9) ** 2) { const D = 90 + 330 * this.R() ** 1.6, s = (this.R() - 0.5) * 0.7, x = this.X(i) + (W.x - W.z * s) * D, z = this.X(j) + (W.z + W.x * s) * D, q = this.at(x, z); if (q >= 0 && this.wet[q] < 0.3 && this.R() < 0.35 + 0.6 * this.fuel[q] && this.light(q)) this.spots.push({ x, z, t: this.t }); }
    } this.on = live; if (this.t % 0.5 < dt) { this.heat.fill(0); for (const k of live) { const i = k % G >> 2, j = ((k / G) | 0) >> 2; this.heat[j * 64 + i] += this.hot[k] / 16; } for (let k = 0; k < this.wet.length; k++) if (this.wet[k] > 0) this.wet[k] = Math.max(0, this.wet[k] * 0.9972 - 0.0006); }
  }
  // water landing: litres at a place, spread softly over about two squares. Returns how many burning squares went out
  douse(x, z, litres) { const r = 31, i0 = Math.floor((x - r + HALF) / C), i1 = Math.floor((x + r + HALF) / C), j0 = Math.floor((z - r + HALF) / C), j1 = Math.floor((z + r + HALF) / C); let s = 0, put = 0; const L = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= G || j >= G) continue; const w = Math.max(0, 1 - Math.hypot(this.X(i) - x, this.X(j) - z) / (r + 8)); if (w > 0) { L.push([j * G + i, w]); s += w; } } for (const [k, w] of L) { this.wet[k] = Math.min(3, this.wet[k] + litres * w / s / 165); if (this.burn[k] > 0 && this.wet[k] > 0.30 + 0.62 * this.hot[k]) { this.burn[k] = -1; this.hot[k] = 0; this.on.splice(this.on.indexOf(k), 1); put++; this.out++; } } return put; }
  upd(x, z) { const f = (x + HALF) / 96 - 0.5, g = (z + HALF) / 96 - 0.5, i = Math.floor(f), j = Math.floor(g), h = (a, b) => (a < 0 || b < 0 || a > 63 || b > 63 ? 0 : this.heat[b * 64 + a]), u = f - i, v = g - j; return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }
  bake() { const T = this.tex; for (let k = 0; k < this.hot.length; k++) { const q = k * 4; T[q] = this.hot[k] * 255; T[q + 1] = this.ash[k] * 255; T[q + 2] = clamp(this.wet[k] / 1.6) * 255; T[q + 3] = this.burn[k] === -1 && this.ash[k] < 0.6 ? 255 : 0; } this.dirty = false; }
}
