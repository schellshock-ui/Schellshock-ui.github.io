// The circuit: centre line, racing line, speed profile, surfaces and all trackside scenery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildPits, buildSkyline, buildTrees, buildPalms } from './buildings.js';
import { mountains, woodland, fans } from './world.js';
import { Relief } from './relief.js';
import { NEW_CIRCUITS } from './circuits.js';
import { buildTunnel, buildBridge, buildSea, buildBanking, buildNeon } from './structures.js';
import { U, floodify, SPOT_PARS, canvasTexture, rng, clamp, lerp, smooth } from './shared.js';

export const HW = 7.0;            // half width of the racing surface (m)
export const PIT = { x0: -330, x1: 330, wallX0: -268, wallX1: 268, wallD: 8.7, laneOut: 21.4, limit: 22.2 }; // limit = 80 km/h
export const SPONSORS = ['AERON', 'VOLTIS', 'KESTREL', 'NOVARA', 'HALCYON', 'ORBITAL', 'PYRE ENERGY', 'MERIDIAN'];

// Control points (x, z) in metres. Start line is at the first point, heading +x.
// All circuits share the main straight and pit complex, so the first and last points match.
const AERON = [
  [0, 0], [300, 0], [440, 0],
  [540, 14], [596, 70], [588, 142], [528, 186],
  [440, 196], [366, 214], [318, 268], [250, 306],
  [160, 296], [80, 300], [0, 340], [-90, 392], [-200, 396],
  [-290, 346], [-330, 262], [-392, 204],
  [-480, 196], [-548, 232], [-612, 196], [-618, 116], [-566, 44],
  [-440, 0], [-300, 0],
];

const MARINA = [
  [0, 0], [300, 0], [440, 0], [530, 12], [568, 66], [562, 140], [512, 186], [430, 200],
  [376, 248], [384, 320], [336, 376], [250, 380], [160, 350], [70, 366], [-10, 336], [-46, 262],
  [-116, 206], [-204, 222], [-250, 296], [-330, 340], [-430, 318], [-510, 250], [-590, 176], [-606, 84], [-552, 16],
  [-440, 0], [-300, 0],
];
const HIGHLAND = [
  [0, 0], [300, 0], [440, 0], [590, 26], [690, 110], [704, 226], [620, 318], [490, 340], [370, 312],
  [264, 352], [176, 440], [44, 486], [-106, 462], [-216, 386], [-340, 352], [-470, 408], [-610, 420],
  [-716, 350], [-744, 226], [-680, 104], [-566, 24], [-440, 0], [-300, 0],
];
// a tight street circuit between the buildings, a flat-out mountain speedway and a desert circuit
const CORVIN = [
  [0, 0], [300, 0], [440, 0], [522, 10], [560, 62], [554, 132], [500, 172], [410, 176], [334, 184], [300, 226], [300, 296], [258, 338], [176, 340],
  [70, 334], [14, 300], [2, 232], [-36, 192], [-112, 186], [-186, 192], [-222, 232], [-226, 302], [-266, 342], [-360, 344], [-446, 336], [-486, 292],
  [-486, 206], [-524, 156], [-596, 134], [-626, 88], [-600, 32], [-540, 4], [-440, 0], [-300, 0],
];
const VALDORO = [
  [0, 0], [300, 0], [440, 0], [610, 22], [724, 96], [764, 214], [734, 334], [624, 412], [460, 432], [250, 434], [124, 436], [56, 460], [-14, 474], [-84, 446], [-156, 434],
  [-400, 432], [-566, 420], [-692, 360], [-756, 250], [-716, 130], [-610, 46], [-440, 0], [-300, 0],
];
const MIRAGE = [
  [0, 0], [300, 0], [440, 0], [562, 16], [644, 80], [652, 172], [592, 232], [492, 236], [398, 212], [312, 236], [286, 312], [340, 384], [328, 452], [240, 490],
  [122, 470], [58, 402], [-4, 332], [-100, 312], [-190, 352], [-232, 430], [-332, 468], [-442, 440], [-500, 362], [-476, 274], [-510, 196], [-606, 170], [-672, 108], [-640, 32], [-540, 4], [-440, 0], [-300, 0],
];
const HILLS = [['rgba(120,140,160,0.9)', 170, 90], ['rgba(84,108,112,0.95)', 200, 70], ['rgba(58,84,66,1)', 230, 46]];
export const CIRCUITS = [
  { name: 'Aeron Park', short: 'Aeron', ctrl: AERON, amp: 1, trees: 1, hills: HILLS, about: 'Flowing parkland circuit' },
  { name: 'Voltis Harbour', short: 'Harbour', ctrl: MARINA, amp: 1, trees: 1, hills: HILLS, city: 'far', about: 'City lights and a waterfront wheel' },
  { name: 'Highland Ring', short: 'Highland', ctrl: HIGHLAND, amp: 1, trees: 1, hills: HILLS, about: 'Fast sweepers in the hills' },
  { name: 'Corvin Streets', short: 'Corvin', ctrl: CORVIN, amp: 0.12, trees: 0, hills: HILLS, city: 'near', walls: 1, about: 'Tight walls, no room for mistakes' },
  { name: 'Valdoro Speedway', short: 'Valdoro', ctrl: VALDORO, quick: 1, amp: 1.1, trees: 1.7, alpine: true, hills: [['rgba(150,168,190,0.95)', 150, 128], ['rgba(98,118,140,0.96)', 190, 100], ['rgba(44,66,58,1)', 232, 52]], about: 'The longest straights of the season' },
  { name: 'Mirage Sands', short: 'Mirage', ctrl: MIRAGE, amp: 1.25, trees: 0, palms: 1, desert: true, dunes: 1, hills: [['rgba(206,170,128,0.75)', 205, 60], ['rgba(190,146,98,0.9)', 222, 44], ['rgba(168,124,80,1)', 240, 26]], about: 'Desert race under the floodlights' },
  ...NEW_CIRCUITS,
];

let amp = 1;                      // how hilly the current circuit is
let relief = null, deck = null;      // height map of the newer circuits, and the bridge if there is one
// `i` is the lap sample you are on. It only matters where the road crosses over itself.
export function heightAt(x, z, i) {
  if (deck && i !== undefined && deck.on[i]) { const t = deck.t, q = ((x - t.px[i]) * t.tx[i] + (z - t.pz[i]) * t.tz[i]) / t.ds, f = Math.floor(q), a = t.W(i + f); return lerp(deck.y[a], deck.y[t.W(a + 1)], q - f); }
  if (relief) return relief.at(x, z);
  const m = smooth(60, 240, z) * amp;
  return m * (5.0 * Math.sin(x * 0.0062 + 0.8) * Math.cos(z * 0.0071 - 0.4) + 3.2 * Math.sin((x * 0.6 + z) * 0.0045 + 2.0) + 2.0);
}

export class Track {
  constructor(k = 0) { this.wet = 0; this.load(k); }

  load(k) {
    const T = this.theme = CIRCUITS[k]; this.id = k; this.name = T.name; amp = T.amp; relief = deck = null;
    const curve = new THREE.CatmullRomCurve3(T.ctrl.map(([x, z, y]) => new THREE.Vector3(x, y || 0, z)), true, 'centripetal');
    curve.arcLengthDivisions = 4000;
    const len = curve.getLength();
    const n = Math.round(len / 2);
    const sp = curve.getSpacedPoints(n);
    this.n = n; this.ds = len / n; this.length = len;
    const F = () => new Float32Array(n);
    this.px = F(); this.pz = F(); this.py = F(); this.tx = F(); this.tz = F(); this.nx = F(); this.nz = F();
    this.kappa = F(); this.wl = F(); this.wr = F(); this.gl = F(); this.gr = F(); this.curb = new Uint8Array(n);
    this.line = F(); this.lx = F(); this.lz = F(); this.vt = F(); this.lk = F();
    for (let i = 0; i < n; i++) { this.px[i] = sp[i].x; this.pz[i] = sp[i].z; this.py[i] = T.elev ? sp[i].y : heightAt(sp[i].x, sp[i].z); }
    const W = (i) => ((i % n) + n) % n;
    this.W = W;
    for (let i = 0; i < n; i++) {
      const a = W(i - 1), b = W(i + 1);
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      this.tx[i] = dx; this.tz[i] = dz; this.nx[i] = -dz; this.nz[i] = dx;
    }
    const raw = F();
    for (let i = 0; i < n; i++) {
      const a = W(i - 2), b = W(i + 2);
      const cr = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      raw[i] = Math.asin(clamp(cr, -1, 1)) / (4 * this.ds);
    }
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += raw[W(i + k)]; this.kappa[i] = s / 7; }

    // stretches inside a tunnel or on a bridge: narrow, walled, no grass
    const near = ([x, z]) => { let b = 0, d = 1e9; for (let i = 0; i < n; i++) { const q = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; };
    this.tun = new Float32Array(n); this.brg = new Uint8Array(n); this.span = {};
    for (const [key, arr] of [['tunnel', this.tun], ['bridge', this.brg]]) if (T[key]) { const a = near(T[key][0]), b = near(T[key][1]); this.span[key] = [a, b]; for (let i = a; i !== W(b + 1); i = W(i + 1)) arr[i] = 1; }
    this._runoff();
    if (T.elev) {
      const y = F(); for (let i = 0; i < n; i++) { let q = 0; for (let k = -9; k <= 9; k++) q += this.py[W(i + k)]; y[i] = q / 19; }
      relief = this.relief = new Relief(this, y, this.brg);
      if (T.bridge) { const [a, b] = this.span.bridge, L = (b - a + n) % n, dy = F(); for (let i = 0; i < n; i++) { const g = relief.at(this.px[i], this.pz[i]), k = (i - a + n) % n; dy[i] = k <= L ? lerp(g, y[i], smooth(0, 14, Math.min(k, L - k))) : g; } deck = this.deck = { on: this.brg, y: dy, t: this }; }
      for (let i = 0; i < n; i++) this.py[i] = heightAt(this.px[i], this.pz[i], i);
    } else this.relief = this.deck = null;
    this._racingLine();
    this._speedProfile(); this.vo = new Float32Array(n); this._speedProfile(1.52, this.kappa, this.vo);
    this.vq = new Float32Array(n); this._speedProfile(1.6, this.lk, this.vq, 1.0);      // vq: the lap of a driver who brakes late and trusts the grip
          // vo: safe speed for a car that is not on the racing line
    this._lights();
    this._drsZones();
    // direction and distance of the next real corner, for drivers who defend the inside
    this.turnS = new Int8Array(n); this.turnD = new Float32Array(n).fill(999); for (let q = 2 * n - 1, s = 0, at = 1e9; q >= 0; q--) { const i = q % n, k = this.lk[i]; if (Math.abs(k) > 0.008) { s = Math.sign(k); at = q; } this.turnS[i] = s; this.turnD[i] = (at - q) * this.ds; }
    this.grid = [];
    if (T.tunnel) { const o = F(); for (let i = 0; i < n; i++) { let q = 0; for (let k = -3; k <= 3; k++) q += this.tun[W(i + k)]; o[i] = this.tun[i] ? q / 7 : 0; } this.tunK = o; } else this.tunK = this.tun;
    for (let k = 0; k < 20; k++) this.grid.push({ x: -9 - k * 8.5, z: (k % 2 ? -1 : 1) * 2.8 });
  }

  // open water: how much of the sea reaches this spot (0 land, 1 sea). d is the distance to the road.
  seaAt(x, z, d = 1e9) { const S = this.theme.sea; if (!S) return 0; let m = 0; for (const [a, b, c, e] of S) m = Math.max(m, smooth(a - 4, a + 4, x) * smooth(b + 4, b - 4, x) * smooth(c - 4, c + 4, z) * smooth(e + 4, e - 4, z)); return m * smooth(11, 15, d); }
  // shelter from rain and daylight on the road, 0 outside, 1 in the tunnel, soft at both mouths
  shelter(i) { return this.tun ? this.tun[i] : 0; }

  onStraight(i) { return Math.abs(this.pz[i]) < 3 && Math.abs(this.px[i]) < 452; }

  _runoff() {
    const { n, W } = this;
    const rl = new Float32Array(n), rr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = this.kappa[i];
      rr[i] = clamp((k - 0.004) * 1150, 0, 20);   // left turn: run-off on the right
      rl[i] = clamp((-k - 0.004) * 1150, 0, 20);
    }
    const dil = (src) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let k = -24; k <= 14; k++) m = Math.max(m, src[W(i + k)]); o[i] = m; } return o; };
    const box = (src, r) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += src[W(i + k)]; o[i] = s / (2 * r + 1); } return o; };
    const gl = box(dil(rl), 16), gr = box(dil(rr), 16);
    let tight = null; if (this.theme.bridge) { const o = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = -12; k <= 12; k++) if (this.brg[W(i + k)]) o[i] = 1; tight = box(o, 10); for (let i = 0; i < n; i++) if (this.brg[i]) tight[i] = 1; }
    for (let i = 0; i < n; i++) {
      const x = this.px[i], st = this.onStraight(i);
      this.gl[i] = st ? 0 : gl[i]; this.gr[i] = st ? 0 : gr[i];
      const tg = tight ? tight[i] : 0;
      if (this.theme.walls) { this.gl[i] = this.gr[i] = 0; } else if (tg) { this.gl[i] *= 1 - tg; this.gr[i] *= 1 - tg; } const open = this.theme.walls ? 2.4 : lerp(5, 2.4, tg);
      let wl = HW + open + this.gl[i], wr = HW + open + this.gr[i];
      if (st) {
        const a = smooth(-392, -PIT.x1, x) * (1 - smooth(PIT.x1, 392, x));
        wl = lerp(wl, PIT.laneOut + 0.4, a);
        wr = lerp(wr, HW + 4, smooth(-440, -400, x) * (1 - smooth(400, 440, x)));
      }
      this.wl[i] = wl; this.wr[i] = wr;
      this.curb[i] = Math.abs(this.kappa[i]) > 0.0055 ? 1 : 0;
    }
    // close small gaps in kerbs
    for (let i = 0; i < n; i++) if (!this.curb[i] && this.curb[W(i - 3)] && this.curb[W(i + 3)]) this.curb[i] = 1;
  }

  _racingLine() {
    const { n, W } = this;
    // minimum-curvature line: relax the bending energy of the path at several scales
    const off = this.line, margin = HW - 1.25;
    const X = (j) => this.px[j] + off[j] * this.nx[j], Z = (j) => this.pz[j] + off[j] * this.nz[j];
    for (const K of [28, 14, 7, 4, 2]) {
      for (let it = 0; it < 420; it++) {
        for (let i = 0; i < n; i++) {
          const a = W(i - K), b = W(i + K), a2 = W(i - 2 * K), b2 = W(i + 2 * K);
          const mx = (4 * (X(a) + X(b)) - (X(a2) + X(b2))) / 6, mz = (4 * (Z(a) + Z(b)) - (Z(a2) + Z(b2))) / 6;
          const o = (mx - this.px[i]) * this.nx[i] + (mz - this.pz[i]) * this.nz[i];
          off[i] += (clamp(o, -margin, margin) - off[i]) * 0.4;
        }
      }
    }
    const tmp = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += off[W(i + k)]; tmp[i] = s / 9; }
    off.set(tmp);
    for (let i = 0; i < n; i++) { this.lx[i] = this.px[i] + off[i] * this.nx[i]; this.lz[i] = this.pz[i] + off[i] * this.nz[i]; }
    const R = 5;
    for (let i = 0; i < n; i++) {
      const a = W(i - R), b = W(i + R);
      const ax = this.lx[i] - this.lx[a], az = this.lz[i] - this.lz[a], bx = this.lx[b] - this.lx[i], bz = this.lz[b] - this.lz[i];
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      const cr = (ax * bz - az * bx) / (la * lb);
      tmp[i] = Math.asin(clamp(cr, -1, 1)) / ((la + lb) * 0.5);
    }
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += tmp[W(i + k)]; this.lk[i] = s / 7; }
  }

  // Target speed along the racing line for a car with grip `mu`. Stored in this.vt for mu = 1.6.
  _speedProfile(mu = 1.46, lk = this.lk, vt = this.vt, kb = 0.8) {
    const { n, W, ds } = this;
    const g = 9.81, kdf = 0.0033, kdrag = 0.00094, VMAX = 93;
    for (let i = 0; i < n; i++) {
      const k = Math.abs(lk[i]);
      vt[i] = k > mu * kdf + 1e-5 ? Math.min(VMAX, Math.sqrt(mu * g / (k - mu * kdf))) : VMAX;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {              // braking
        const j = W(i + 1), v = vt[j];
        let ab = kb * mu * (g + kdf * v * v) + kdrag * v * v; if (kb > 0.8) { const lat = v * v * Math.abs(lk[i]) / (mu * (g + kdf * v * v)); ab *= Math.sqrt(Math.max(0.12, 1 - Math.min(1, lat * lat))); }      // tyres that are turning cannot brake as hard
        vt[i] = Math.min(vt[i], Math.sqrt(v * v + 2 * ab * ds));
      }
      for (let i = 0; i < n; i++) {                   // acceleration
        const j = W(i - 1), v = Math.max(vt[j], 5);
        const aa = Math.min(660000 / (800 * v), 11.5) - kdrag * v * v;
        vt[i] = Math.min(vt[i], Math.sqrt(v * v + 2 * Math.max(aa, 0.2) * ds));
      }
    }
  }

  // DRS zones: the main straight and the longest other flat-out sections. Each has a detection point just before it.
  _drsZones() {
    const { n, W, vt, ds } = this, flat = (i) => Math.abs(this.lk[i]) < 0.0034; let runs = [];
    let s0 = 0; while (flat(s0) && s0 < n) s0++;                                  // start counting inside a corner
    for (let k = 1, a = -1; k <= n; k++) { const i = W(s0 + k), f = flat(i) && k < n; if (f && a < 0) a = k; if (!f && a >= 0) { runs.push([a, k]); a = -1; } }
    runs = runs.map(([a, b]) => { let e = b; for (let k = a + 8; k < b + 40; k++) if (vt[W(s0 + k + 3)] < vt[W(s0 + k)] - 0.6 && k > a + 30) { e = k; break; } return { a: s0 + a, e: s0 + Math.min(e, b), len: (Math.min(e, b) - a) * ds }; });
    this.drs = runs.filter((r) => r.len > 185).sort((x, y) => y.len - x.len).slice(0, 3).map((r) => ({ det: W(r.a - Math.round(50 / ds)), from: W(r.a + Math.round(45 / ds)), to: W(r.e - 2), len: r.len }));
  }
  // water at one spot of the road: rain everywhere, a shower on part of the lap, minus the dry line cars have cut
  groove(i, d) { const q = d - this.line[i]; return Math.exp(-q * q / 5.5); }
  wetAt(i, d) { if (this.tun[i]) return 0; const s = this.shower; let w = this.wet; if (s && s.a > 0) { const L = this.length, q = Math.abs(((i * this.ds - s.x + L * 1.5) % L) - L * 0.5); w = Math.max(w, s.a * (1 - smooth(s.w * 0.65, s.w, q))); } return w <= 0 ? 0 : clamp(w - (this.dry || 0) * 0.85 * smooth(0.25, 0.75, d === undefined ? 1 : this.groove(i, d)), 0, 1); }
  inZone(i) { for (let k = 0; k < this.drs.length; k++) { const z = this.drs[k], L = (z.to - z.from + this.n) % this.n; if ((i - z.from + this.n) % this.n <= L) return k; } return -1; }

  _lights() {
    const { n } = this;
    this.towers = [];
    let side = 1;
    for (let i = 8; i < n - 10; i += 30) {
      const d = side > 0 ? this.wl[i] + 3.2 : -(this.wr[i] + 3.2);
      const x = this.px[i] + this.nx[i] * d, z = this.pz[i] + this.nz[i] * d;
      if (this.theme.fresh) { let hit = this.tun[i] || this.seaAt(x, z) > 0.3; for (let q = 0; q < n && !hit; q += 2) if (Math.hypot(x - this.px[q], z - this.pz[q]) < Math.min(this.wl[q], this.wr[q]) + 1.4) hit = 1; if (hit) { side = -side; continue; } }
      this.towers.push({ x, z, y: heightAt(x, z), h: 27, i, side, ax: this.px[i] - x, az: this.pz[i] - z });
      side = -side;
    }
  }

  floodAt(x, z) {
    let s = 0;
    for (const t of this.towers) {
      // each tower lights a pool centred a little toward the track
      const cx = t.x + t.ax * 0.75, cz = t.z + t.az * 0.75;
      const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (d2 < 22500) { const f = 1 / (1 + d2 / 900); s += f * f; }
    }
    return 0.62 * smooth(0.0, 0.03, s) + 0.30 * Math.min(s, 1.0);      // even light everywhere, only a little brighter under each tower
  }

  // Nearest centre-line sample to (x, z). `hint` is the last known index (or -1 for a full search).
  locate(x, z, hint = -1, out = {}) {
    const { n, W } = this;
    let best = 0, bd = 1e18;
    if (hint < 0) {
      for (let i = 0; i < n; i += 4) { const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2; if (d < bd) { bd = d; best = i; } }
      hint = best; bd = 1e18;
    }
    for (let k = -12; k <= 12; k++) { const i = W(hint + k); const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2; if (d < bd) { bd = d; best = i; } }
    const dx = x - this.px[best], dz = z - this.pz[best];
    out.i = best;
    out.d = dx * this.nx[best] + dz * this.nz[best];
    out.along = dx * this.tx[best] + dz * this.tz[best];
    return out;
  }

  // 0 road, 1 kerb, 2 grass, 3 gravel, 4 pit lane
  surface(i, d) {
    const ad = Math.abs(d);
    if (ad <= HW) return 0;
    if (this.onStraight(i) && d > 0 && Math.abs(this.px[i]) < 392) return 4;
    if (this.theme.walls || this.brg[i] || (this.curb[i] && ad <= HW + 1.5)) return 1;
    const g = d > 0 ? this.gl[i] : this.gr[i];
    if (g > 1.5 && ad > HW + 2.4 && ad < HW + 2.6 + g) return 3;
    return 2;
  }

  // ---------------------------------------------------------------- geometry helpers
  _ribbon({ left, right, y = 0.05, div = 4, uTile = 6, vTile = 6, from = 0, to = this.n, skip = null, groove = false }) {
    const { n, W, ds } = this;
    const pos = [], nor = [], uv = [], fl = [], gv = [], tv = [], idx = [];
    const closed = from === 0 && to === n;
    const rows = to - from + 1;
    let v0 = 0;
    for (let r = 0; r < rows; r++) {
      const i = W(from + r), s = (from + r) * ds;
      const L = left(i), R = right(i);
      for (let j = 0; j <= div; j++) {
        const d = lerp(L, R, j / div);
        const x = this.px[i] + this.nx[i] * d, z = this.pz[i] + this.nz[i] * d;
        const h = heightAt(x, z, i);
        const e = 1.5, gx = (heightAt(x + e, z, i) - h) / e, gz = (heightAt(x, z + e, i) - h) / e;
        const il = 1 / Math.hypot(gx, 1, gz);
        pos.push(x, h + y, z); nor.push(-gx * il, il, -gz * il);
        uv.push(d / uTile, s / vTile);
        fl.push(this.floodAt(x, z));
        if (groove) tv.push(this.tunK[i]);
        if (groove) gv.push(Math.exp(-((d - this.line[i]) ** 2) / 5.5) * (0.65 + 0.35 * smooth(0.003, 0.012, Math.abs(this.lk[i]))));
      }
      if (r > 0 && !(skip && skip(i))) {
        const a = v0 - (div + 1), b = v0;
        for (let j = 0; j < div; j++) idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1);
      }
      v0 += div + 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFlood', new THREE.Float32BufferAttribute(fl, 1));
    if (groove) { g.setAttribute('aGroove', new THREE.Float32BufferAttribute(gv, 1)); g.setAttribute('aTun', new THREE.Float32BufferAttribute(tv, 1)); }
    g.setIndex(idx);
    return g;
  }

  // vertical strip following an offset curve (barriers, fences, boards)
  _wall({ dist, y0, y1, from = 0, to = this.n, uTile = 4, skip = null, uv0 = 0, uv1 = 1, uFixed = null }) {
    const { n, W, ds } = this;
    const pos = [], nor = [], uv = [], fl = [], idx = [];
    const rows = to - from + 1;
    for (let r = 0; r < rows; r++) {
      const i = W(from + r), d = dist(i);
      const x = this.px[i] + this.nx[i] * d, z = this.pz[i] + this.nz[i] * d, h = heightAt(x, z, i);
      const sgn = d > 0 ? -1 : 1, f = this.floodAt(x, z) * 0.8;
      const u = uFixed ? uFixed(r, rows - 1) : (from + r) * ds / uTile;
      pos.push(x, h + y0, z, x, h + y1, z);
      nor.push(this.nx[i] * sgn, 0.25, this.nz[i] * sgn, this.nx[i] * sgn, 0.25, this.nz[i] * sgn);
      uv.push(u, uv0, u, uv1); fl.push(f, f);
      if (r > 0 && !(skip && skip(i))) { const a = (r - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFlood', new THREE.Float32BufferAttribute(fl, 1));
    g.setIndex(idx);
    return g;
  }

  // ---------------------------------------------------------------- scene
  build(scene, tex, quality) {
    this._tex = tex; this.shiny = [];
    const { n } = this;
    const group = new THREE.Group();
    scene.add(group);
    this.group = group;
    const R = rng(11);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const add = (geo, mat, opts = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = opts.receive !== false; m.castShadow = !!opts.cast;
      if (opts.order) m.renderOrder = opts.order;
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m); return m;
    };
    const po = (mat, f) => { mat.polygonOffset = true; mat.polygonOffsetFactor = -f; mat.polygonOffsetUnits = -f * 2; return mat; };
    for (const t of [tex.asphalt, tex.asphaltN, tex.grass, tex.gravel]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = quality.aniso; }
    tex.asphalt.colorSpace = tex.grass.colorSpace = tex.gravel.colorSpace = THREE.SRGBColorSpace;

    // ---- terrain
    {
      const rl = this.relief, g = rl ? new THREE.PlaneGeometry(3000, 2600, 260, 226) : new THREE.PlaneGeometry(3000, 2600, 150, 130);
      g.rotateX(-Math.PI / 2); g.translate(-10, 0, 190);
      const p = g.attributes.position, fl = new Float32Array(p.count), col = new Float32Array(p.count * 3), uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        p.setY(i, heightAt(x, z) - (rl ? 0.05 + 0.55 * smooth(21, 15, rl.dist(x, z)) : 0.02));
        fl[i] = this.floodAt(x, z);
        const v = 0.86 + 0.2 * (Math.sin(x * 0.011 + 1.3) * Math.sin(z * 0.013) * 0.5 + 0.5) + (R() - 0.5) * 0.06;
        col[i * 3] = v * 1.02; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 0.94;
        uv.setXY(i, x / 9, z / 9);
      }
      g.computeVertexNormals();
      g.setAttribute('aFlood', new THREE.BufferAttribute(fl, 1));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const TH = this.theme, riv = TH.city === 'riviera', m = std({ map: TH.desert ? tex.gravel : TH.walls && !riv ? tex.asphalt : tex.grass, roughness: 1, vertexColors: true, color: TH.desert ? 0xe2b884 : riv ? 0xb8b08c : TH.walls ? 0xffffff : TH.alpine ? 0xa3b494 : 0xb9c2a8 }); if (TH.walls && !riv) m.color.setScalar(1.9);
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb *= 0.72 + 0.56 * texture2D(map, vMapUv * 0.043).g * 1.6;`);
      };
      add(g, floodify(m, { key: 'terrain' }));
    }

    // ---- verge (mown grass beside the track) and gravel traps
    {
      const TH = this.theme, m = std({ map: TH.desert ? tex.gravel : TH.walls ? tex.asphalt : tex.grass, roughness: 1, color: TH.desert ? 0xf0c896 : 0xc6cfae }); if (TH.walls) m.color.setRGB(2.1, 2.1, 2.05);
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb *= (0.9 + 0.1 * step(0.5, fract(vMapUv.x * 1.2))) * (0.8 + 0.4 * texture2D(map, vMapUv * 0.09).g * 1.4);`);
      };
      po(floodify(m, { key: 'verge' }), 1);
      const ex = this.relief ? 13 : 1, dv = this.relief ? 5 : 2;
      const edge = (sd) => (i) => { const w = (sd > 0 ? this.wl[i] : this.wr[i]); return sd * (w + (this.brg[i] ? 0.4 : this.tun[i] || this.theme.sea ? 1 : ex)); };
      add(this._ribbon({ left: edge(1), right: () => HW - 0.5, y: 0.0, div: dv, uTile: 5, vTile: 5 }), m);
      add(this._ribbon({ left: () => -(HW - 0.5), right: edge(-1), y: 0.0, div: dv, uTile: 5, vTile: 5 }), m);
      const gm = po(floodify(std({ map: tex.gravel, roughness: 1, color: this.theme.desert ? 0xb98a5c : 0xd9d2c4 })), 2);
      const noG = (side) => (i) => (side > 0 ? this.gl[i] : this.gr[i]) < 1.5 || (side > 0 ? this.gl[this.W(i - 1)] : this.gr[this.W(i - 1)]) < 1.5;
      add(this._ribbon({ left: (i) => HW + 2.6 + this.gl[i], right: () => HW + 2.4, y: 0.012, div: 2, uTile: 4, vTile: 4, skip: noG(1) }), gm);
      add(this._ribbon({ left: () => -(HW + 2.4), right: (i) => -(HW + 2.6 + this.gr[i]), y: 0.012, div: 2, uTile: 4, vTile: 4, skip: noG(-1) }), gm);
    }

    // ---- racing surface
    {
      const m = std({ map: tex.asphalt, normalMap: tex.asphaltN, roughness: 0.86, metalness: 0 });
      m.color.setScalar(1.55); m.normalScale.set(0.3, 0.3);
      floodify(m, { key: 'road' });
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => {
        prev(s, r);
        s.uniforms.uSpotPos = U.uSpotPos; Object.assign(s.uniforms, { uWet: U.uWet, uShower: U.uShower, uDry: U.uDry, uRubber: U.uRubber });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGroove, aTun;\nvarying float vGroove, vTun;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroove = aGroove; vTun = aTun;');
        s.fragmentShader = s.fragmentShader
          .replace('uniform float uNight;\nuniform vec3 uFloodCol;', SPOT_PARS + '\nuniform float uWet, uDry, uRubber; uniform vec4 uShower;\nvarying float vGroove, vTun; float gWet;\nfloat h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float blotch = sin(vMapUv.x * 0.83) * sin(vMapUv.y * 0.31 + 1.7) * 0.6 + sin(vMapUv.x * 2.9 + vMapUv.y * 1.3) * 0.4;
            float streak = texture2D(map, vec2(vMapUv.x * 0.6, vMapUv.y * 0.012)).r - 0.31;
            diffuseColor.rgb *= 1.0 + 0.07 * blotch + 1.5 * streak;
            float lap = mod(vMapUv.y * 2.0 - uShower.x + uShower.w * 0.5, uShower.w) - uShower.w * 0.5;
            gWet = clamp(max(uWet, uShower.z * smoothstep(uShower.y, uShower.y * 0.65, abs(lap))) - uDry * 0.85 * smoothstep(0.25, 0.75, vGroove), 0.0, 1.0) * (1.0 - vTun);
            // the line darkens and shines as the race goes on; crumbs of rubber collect beside it
            diffuseColor.rgb *= mix(1.0, mix(0.62, 0.36, uRubber), vGroove * 0.88);
            { float cd = length(vViewPosition); float off = smoothstep(0.3, 0.04, vGroove) * smoothstep(3.5, 3.1, abs(vMapUv.x)); vec2 q = vMapUv * 2.0 * 21.0; float mk = step(1.0 - 0.11 * uRubber * off * (0.35 + 0.65 * h2(floor(vMapUv * vec2(0.9, 0.35)))), h2(floor(q))) * (1.0 - smoothstep(0.1, 0.42, length(fract(q) - 0.5))); diffuseColor.rgb *= 1.0 - 0.8 * mk * smoothstep(34.0, 10.0, cd); diffuseColor.rgb *= 1.0 - 0.1 * uRubber * off * smoothstep(8.0, 40.0, cd); }
            diffuseColor.rgb *= mix(1.0, 0.55, gWet);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, 0.5, vGroove * 0.7);
            roughnessFactor = mix(roughnessFactor, 0.17, gWet);`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            reflectedLight.directSpecular += spotSpecular(normal, geometryViewDir, geometryPosition, mix(22.0, 260.0, gWet), mix(0.22, 2.4, gWet) * (1.0 + vGroove)) * (1.0 - vTun);
            if (vTun > 0.001) { float lp = 0.72 + 0.28 * cos(vMapUv.y * 2.0 * 0.7854), ed = 0.75 + 0.25 * cos(vMapUv.x * 1.2); reflectedLight.directDiffuse *= 1.0 - vTun; reflectedLight.indirectDiffuse *= 1.0 - 0.85 * vTun; reflectedLight.directSpecular *= 1.0 - vTun; reflectedLight.indirectSpecular *= 1.0 - 0.8 * vTun; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.82, 0.56) * 1.7 * lp * ed * vTun; }`)
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>
            float pud = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(vMapUv.x * 0.9 + sin(vMapUv.y * 0.23) * 2.0) * sin(vMapUv.y * 0.37 + 1.0));
            gl_FragColor.a = 1.0 - gWet * (0.62 + 0.38 * pud);`);
      };
      po(m, 3);
      this.roadMat = m;
      add(this._ribbon({ left: () => HW, right: () => -HW, y: 0.035, div: 8, uTile: 2.0, vTile: 2.0, groove: true }), m);

      // pit apron and pit lane (lighter, older asphalt)
      const pm = po(floodify(std({ map: tex.asphalt, normalMap: tex.asphaltN, roughness: 0.9 })), 3);
      pm.color.setScalar(2.3); pm.normalScale.set(0.3, 0.3);
      const ia = this._find(-392), ib = this._find(392);
      add(this._ribbon({ left: (i) => this.wl[i] + 0.6, right: () => HW, y: 0.03, div: 3, uTile: 2.0, vTile: 2.0, from: ia - n, to: ib }), pm);
    }

    // ---- painted lines, kerbs, start line, grid
    {
      const white = po(floodify(std({ color: 0xe9e9e4, roughness: 0.7 })), 5);
      add(this._ribbon({ left: () => HW - 0.12, right: () => HW - 0.34, y: 0.04, div: 1 }), white);
      add(this._ribbon({ left: () => -(HW - 0.34), right: () => -(HW - 0.12), y: 0.04, div: 1 }), white);
      const kt = canvasTexture(64, 128, (c) => {
        c.fillStyle = '#c8261f'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#e8e6df'; c.fillRect(0, 64, 64, 64);
        for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(20,20,20,${Math.random() * 0.12})`; c.fillRect(Math.random() * 64, Math.random() * 128, 3, 2); }
      });
      const km = po(floodify(std({ map: kt, roughness: 0.75 })), 5);
      const nk = (i) => !this.curb[i] || !this.curb[this.W(i - 1)];
      add(this._ribbon({ left: () => HW + 1.5, right: () => HW - 0.1, y: 0.05, div: 1, uTile: 100, vTile: 5, skip: nk }), km);
      add(this._ribbon({ left: () => -(HW - 0.1), right: () => -(HW + 1.5), y: 0.05, div: 1, uTile: 100, vTile: 5, skip: nk }), km);

      // pit lane lines
      const ia = this._find(-PIT.wallX1 - 40), ib = this._find(PIT.wallX1 + 40);
      add(this._ribbon({ left: () => 14.4, right: () => 14.2, y: 0.04, div: 1, from: ia - n, to: ib }), white);
      // start/finish chequer
      const ct = canvasTexture(256, 32, (c) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f2f2f2'; c.fillRect(x * 16, y * 16, 16, 16); } });
      const cm = po(floodify(std({ map: ct, roughness: 0.7 })), 5);
      const sg = new THREE.PlaneGeometry(1.2, HW * 2); sg.rotateX(-Math.PI / 2); sg.translate(0, 0.045, 0);
      sg.setAttribute('aFlood', new THREE.BufferAttribute(new Float32Array(4).fill(this.floodAt(0, 0)), 1));
      const uvs = sg.attributes.uv; for (let i = 0; i < 4; i++) uvs.setXY(i, uvs.getY(i), uvs.getX(i));
      add(sg, cm);
      // grid boxes
      const gg = [];
      for (let k = 0; k < 20; k++) {
        const { x, z } = this.grid[k];
        const a = new THREE.PlaneGeometry(0.16, 2.6); a.rotateX(-Math.PI / 2); a.translate(x + 2.9, 0.045, z);
        const b1 = new THREE.PlaneGeometry(0.9, 0.16); b1.rotateX(-Math.PI / 2); b1.translate(x + 2.45, 0.045, z - 1.3);
        const b2 = b1.clone(); b2.translate(0, 0, 2.6);
        gg.push(a, b1, b2);
      }
      const ggm = mergeGeometries(gg);
      ggm.setAttribute('aFlood', new THREE.BufferAttribute(new Float32Array(ggm.attributes.position.count).fill(0.9), 1));
      add(ggm, white);
    }

    // ---- barriers, sponsor boards, fences
    {
      const bt = canvasTexture(256, 128, (c) => {
        c.fillStyle = '#9a9b98'; c.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '30,30,30' : '230,230,230'},${Math.random() * 0.08})`; c.fillRect(Math.random() * 256, Math.random() * 128, 4, 3); }
        const rail = (y) => { const g = c.createLinearGradient(0, y, 0, y + 26); g.addColorStop(0, '#70757a'); g.addColorStop(0.3, '#d5dade'); g.addColorStop(0.55, '#8d9398'); g.addColorStop(0.8, '#c3c8cc'); g.addColorStop(1, '#5d6165'); c.fillStyle = g; c.fillRect(0, y, 256, 26); };
        rail(18); rail(58);
        c.fillStyle = '#4b4f52'; for (let x = 20; x < 256; x += 128) c.fillRect(x, 10, 10, 118);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 108, 256, 20);
      });
      const bm = floodify(std({ map: bt, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide }));
      const pitGap = (i) => this.onStraight(i) && Math.abs(this.px[i]) < 400, inT = (i) => this.tun[i] > 0;
      add(this._wall({ dist: (i) => this.wl[i], y0: -0.1, y1: 1.05, uTile: 4, skip: (i) => pitGap(i) || inT(i) }), bm, { cast: true });
      add(this._wall({ dist: (i) => -this.wr[i], y0: -0.1, y1: 1.05, uTile: 4, skip: inT }), bm, { cast: true });

      // pit wall (between the main straight and the pit lane)
      const wt = canvasTexture(128, 64, (c) => {
        c.fillStyle = '#d9d9d6'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#1b2433'; c.fillRect(0, 0, 128, 22);
        c.fillStyle = '#c9c9c4'; c.fillRect(0, 22, 128, 3);
        for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; c.fillRect(Math.random() * 128, Math.random() * 64, 5, 2); }
      });
      const wm = floodify(std({ map: wt, roughness: 0.8, side: THREE.DoubleSide }));
      const wa = this._find(-PIT.wallX1), wb = this._find(PIT.wallX1);
      add(this._wall({ dist: () => PIT.wallD, y0: -0.1, y1: 1.15, from: wa - n, to: wb, uTile: 3 }), wm, { cast: true });

      // sponsor boards
      const rows = SPONSORS.length;
      const cols = [['#0b1a3a', '#ffffff'], ['#f2c400', '#101010'], ['#c4161c', '#ffffff'], ['#0e7a5b', '#ffffff'], ['#111111', '#ff7a00'], ['#ffffff', '#12307a'], ['#ff5a1f', '#ffffff'], ['#3a1d7a', '#e9e2ff']];
      const st = canvasTexture(1024, 1024, (c) => {
        for (let r = 0; r < rows; r++) {
          const y = r * 128; c.fillStyle = cols[r][0]; c.fillRect(0, y, 1024, 128);
          c.fillStyle = cols[r][1]; c.font = 'italic 900 62px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.save(); c.translate(0, y + 66); c.scale(0.62, 1);
          for (const cx of [275, 826, 1377]) c.fillText(SPONSORS[r], cx, 0, 500);
          c.restore();
        }
      }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
      this.sponsorTex = st;
      const smB = std({ map: st, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.0 });
      smB.onBeforeCompile = (sh) => {            // keep the wording readable from both sides
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_fragment>', 'vec2 bu = vMapUv; if (dFdx(vMapUv.x) < 0.0) bu.x = 1.0 - bu.x;\ndiffuseColor *= texture2D(map, bu);')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, bu).rgb;');
      };
      const sm = floodify(smB, { key: 'board' });
      this.boardMat = sm;
      const boards = [];
      for (const side of [1, -1]) {
        for (let i = 4; i < n - 12; i += 10) {
          if (side > 0 && pitGap(i) || this.tun[i] || this.tun[i + 8]) continue;
          if (R() < 0.28) continue;
          const r = Math.floor(R() * rows);
          boards.push(this._wall({ dist: (j) => side * ((side > 0 ? this.wl[j] : this.wr[j]) + 0.12), y0: 1.05, y1: 2.15, from: i, to: i + 8, uv0: 1 - (r + 1) / rows + 0.002, uv1: 1 - r / rows - 0.002, uFixed: (k, m) => (side > 0 ? 1 - k / m : k / m) }));
        }
      }
      add(mergeGeometries(boards), sm, { cast: true });

      // catch fencing in spectator areas
      const ft = canvasTexture(64, 64, (c) => {
        c.clearRect(0, 0, 64, 64); c.strokeStyle = 'rgba(140,146,152,1)'; c.lineWidth = 1.5;
        for (let k = -64; k < 128; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 64, 64); c.stroke(); c.beginPath(); c.moveTo(k + 64, 0); c.lineTo(k, 64); c.stroke(); }
      });
      const fm = floodify(new THREE.MeshStandardMaterial({ map: ft, transparent: true, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5, depthWrite: false, opacity: 0.4 }), { key: 'fence' });
      ft.anisotropy = 8;
      // fence posts and top rail
      const postT = canvasTexture(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.fillStyle = '#7d8388'; c.fillRect(0, 0, 3, 64); c.fillRect(0, 0, 64, 2); c.fillRect(0, 60, 64, 3); });
      const pmat = floodify(new THREE.MeshStandardMaterial({ map: postT, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 }), { key: 'post' });
      const fa = this._find(-430), fb = this._find(430);
      add(this._wall({ dist: (i) => -(this.wr[i] + 0.25), y0: 1.05, y1: 4.4, from: fa - n, to: fb, uTile: 0.9, uv0: 0, uv1: 3.7 }), fm, { order: 5 });
      add(this._wall({ dist: () => PIT.wallD + 0.05, y0: 1.15, y1: 3.2, from: wa - n, to: wb, uTile: 0.9, uv0: 0, uv1: 2.3 }), fm, { order: 5 });
      add(this._wall({ dist: (i) => -(this.wr[i] + 0.25), y0: 1.05, y1: 4.4, from: fa - n, to: fb, uTile: 4, uv0: 0, uv1: 1 }), pmat);
      add(this._wall({ dist: () => PIT.wallD + 0.05, y0: 1.15, y1: 3.2, from: wa - n, to: wb, uTile: 4, uv0: 0, uv1: 1 }), pmat);
    }

    {
      const g = this._ribbon({ left: (i) => this.line[i] + 0.32, right: (i) => this.line[i] - 0.32, y: 0.045, div: 1 });
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let r = 0; r <= n; r++) {
        const i = this.W(r), braking = this.vt[this.W(i + 5)] < this.vt[i] - 0.45, slow = this.vt[i] < 62;
        const c = braking ? [1.0, 0.1, 0.06] : slow ? [1.0, 0.72, 0.05] : [0.12, 0.95, 0.3];
        for (let j = 0; j < 2; j++) col.set(c, (r * 2 + j) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const lm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
      this.lineMesh = add(g, lm, { receive: false, order: 2 });
    }
    { // DRS boards at the start of each zone
      const dt = canvasTexture(256, 128, (c) => { c.fillStyle = '#0a1b1e'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#38d6b4'; c.fillRect(0, 0, 256, 12); c.fillRect(0, 116, 256, 12); c.fillStyle = '#fff'; c.font = '900 84px Archivo,Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DRS', 128, 68); });
      const gs = [], posts = [];
      for (const z of this.drs) for (const sd of [1, -1]) { const i = z.from, d = sd * ((sd > 0 ? this.wl[i] : this.wr[i]) + 0.6), x = this.px[i] + this.nx[i] * d, zz = this.pz[i] + this.nz[i] * d; if (sd > 0 && this.onStraight(i)) continue; const yaw = Math.atan2(-this.tx[i], -this.tz[i]), y = heightAt(x, zz); gs.push(new THREE.PlaneGeometry(2.4, 1.2).rotateY(yaw).translate(x, y + 3.1, zz)); posts.push(new THREE.BoxGeometry(0.12, 2.6, 0.12).translate(x, y + 1.3, zz)); }
      if (gs.length) { add(mergeGeometries(gs), new THREE.MeshBasicMaterial({ map: dt, side: THREE.DoubleSide }), { receive: false }); add(mergeGeometries(posts), std({ color: 0x3a3f45 })); }
    }
    // ---- tyre walls on the outside of the corners
    {
      const tw = canvasTexture(128, 96, (c) => { for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const x = k * 32, y = r * 32, g = c.createLinearGradient(x, 0, x + 32, 0); g.addColorStop(0, '#050506'); g.addColorStop(0.45, '#3a3b3f'); g.addColorStop(1, '#070708'); c.fillStyle = g; c.fillRect(x, y, 32, 32); c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x, y + 28, 32, 4); }
        c.fillStyle = '#d8d8d4'; c.fillRect(0, 34, 64, 24); c.fillStyle = '#c5221c'; c.fillRect(64, 34, 64, 24); });
      const tm = floodify(std({ map: tw, roughness: 0.85, side: THREE.DoubleSide }));
      const no = (sd) => (i) => (sd > 0 ? this.gl[i] : this.gr[i]) < 6;
      for (const sd of [1, -1]) add(this._wall({ dist: (i) => sd * ((sd > 0 ? this.wl[i] : this.wr[i]) - 0.75), y0: 0, y1: 0.98, uTile: 2.4, skip: no(sd) }), tm, { cast: true });
    }
    // ---- grass blades standing up along the verges
    if (quality.tufts && !this.theme.desert && !this.theme.walls) {
      const gt = canvasTexture(128, 64, (c) => { c.clearRect(0, 0, 128, 64); for (let i = 0; i < 150; i++) { const x = Math.random() * 128, h = 16 + Math.random() * 44, k = 0.6 + Math.random() * 0.5; c.strokeStyle = `rgb(${86 * k | 0},${112 * k | 0},${48 * k | 0})`; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, 64); c.quadraticCurveTo(x, 64 - h * 0.6, x + (Math.random() - 0.5) * 18, 64 - h); c.stroke(); } }, { wrapT: THREE.ClampToEdgeWrapping });
      const gb = new THREE.MeshLambertMaterial({ map: gt, alphaTest: 0.35, side: THREE.DoubleSide });
      gb.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
      const gs = [];
      for (let k = 0; k < quality.tufts; k++) {
        const i = Math.floor(R() * n), sd = R() < 0.5 ? 1 : -1; if (sd > 0 && this.onStraight(i)) continue;
        const gv = sd > 0 ? this.gl[i] : this.gr[i], lim = (sd > 0 ? this.wl[i] : this.wr[i]) - 0.8;
        const d = gv > 1.5 ? HW + 2.7 + gv + R() * 1.5 : HW + 1.7 + R() * (lim - HW - 1.7); if (d > lim) continue;
        const x = this.px[i] + this.nx[i] * d * sd, z = this.pz[i] + this.nz[i] * d * sd, g = new THREE.PlaneGeometry(1.1 + R() * 0.8, 0.16 + R() * 0.14);
        g.translate(0, 0.07, 0); g.rotateY(R() * 3.14); g.translate(x, heightAt(x, z), z); const nn = g.attributes.normal; for (let q = 0; q < 4; q++) nn.setXYZ(q, 0, 1, 0);
        g.setAttribute('aFlood', new THREE.BufferAttribute(new Float32Array(4).fill(this.floodAt(x, z)), 1)); gs.push(g);
      }
      add(mergeGeometries(gs), floodify(gb, { key: 'tuft' }));
    }
    this._buildings(add, std, R);
    { const TH = this.theme; if (TH.tunnel) buildTunnel(this, add, std); if (TH.bridge) buildBridge(this, add, std); if (TH.sea) buildSea(this, add, std); else this.waterMat = this.harbourMat = null; if (TH.banking) buildBanking(this, add, std); if (TH.city === 'neon') buildNeon(this, add, std); else this.tubeMat = null; }
    this._lightTowers(add, std);
    if (this.theme.trees) { buildTrees(this, group, quality); woodland(this, group, quality); } if (quality.tufts) fans(this, group); if (this.theme.palms) buildPalms(this, add, std);
    this._backdrop(group);
  }

  _find(x) { // sample index on the main straight closest to world x
    let best = 0, bd = 1e9;
    for (let i = 0; i < this.n; i++) if (Math.abs(this.pz[i]) < 3) { const d = Math.abs(this.px[i] - x); if (d < bd) { bd = d; best = i; } }
    return best;
  }

  _buildings(add, std, R) {
    const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; };
    buildPits(this, add, std);
    if (this.theme.city) buildSkyline(this, add, std); else this.cityMat = this.topsMat = this.wheelMesh = null;
    const dark = floodify(std({ color: 0x2a2d33, roughness: 0.6, metalness: 0.3 }), { constant: 0.35 });
    // ---- grandstands
    const crowd = canvasTexture(1280, 640, (c) => {
      c.fillStyle = '#191c21'; c.fillRect(0, 0, 1280, 640); const K = rng(3), pickS = (a) => a[Math.floor(K() * a.length)];
      const shirts = ['#d32f2f', '#f5f5f5', '#1e88e5', '#fdd835', '#fb8c00', '#2e7d32', '#eeeeee', '#b71c1c', '#00acc1', '#f06292', '#1b1b1f', '#ff7043', '#c62828', '#ffffff', '#3949ab', '#8d6e63'], skins = ['#f1c7a8', '#e8b796', '#c98e6b', '#a56a48', '#7a4a30'], hair = ['#1c1410', '#3a2618', '#6b4a2a', '#b98d4e', '#8a8a8a'];
      const dark = (h, k) => { const n = parseInt(h.slice(1), 16); return `rgb(${(n >> 16) * k | 0},${((n >> 8) & 255) * k | 0},${(n & 255) * k | 0})`; };
      for (let y = 0; y < 16; y++) for (let x = 0; x < 40; x++) {
        const cx = x * 32 + 16, by = y * 40; c.fillStyle = (x >> 3) % 2 ? '#0e7a72' : '#c9ced3'; c.fillRect(cx - 12, by + 19, 24, 21); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(cx - 12, by + 34, 24, 6); if (K() < 0.06) continue;
        const px = cx + (K() - 0.5) * 6, sh = pickS(shirts), sk = pickS(skins), s = 0.92 + K() * 0.16, hy = by + 11 + K() * 3; const g = c.createLinearGradient(px - 12, 0, px + 12, 0); g.addColorStop(0, dark(sh, 0.62)); g.addColorStop(0.45, sh); g.addColorStop(1, dark(sh, 0.72));
        c.fillStyle = g; c.beginPath(); c.moveTo(px - 11 * s, by + 40); c.lineTo(px - 11 * s, hy + 13); c.quadraticCurveTo(px - 10 * s, hy + 8, px - 4, hy + 7); c.lineTo(px + 4, hy + 7); c.quadraticCurveTo(px + 10 * s, hy + 8, px + 11 * s, hy + 13); c.lineTo(px + 11 * s, by + 40); c.fill();
        const ar = K(); c.strokeStyle = sk; c.lineWidth = 4; c.lineCap = 'round'; if (ar < 0.16) { c.beginPath(); c.moveTo(px - 9, hy + 12); c.lineTo(px - 11, hy - 6); c.moveTo(px + 9, hy + 12); c.lineTo(px + 11, hy - 6); c.stroke(); } else if (ar < 0.4) { c.beginPath(); c.moveTo(px - 8, hy + 22); c.lineTo(px, hy + 17); c.lineTo(px + 8, hy + 22); c.stroke(); }
        c.fillStyle = sk; c.fillRect(px - 2.2, hy + 3, 4.4, 5); c.beginPath(); c.ellipse(px, hy, 4.8, 5.8, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(px + 2, hy + 1, 2.8, 4.8, 0, 0, 7); c.fill();
        if (K() < 0.42) { c.fillStyle = pickS(shirts); c.beginPath(); c.arc(px, hy - 1.6, 5.2, Math.PI, 0); c.fill(); c.fillRect(px - 5, hy - 2.4, 11, 1.8); } else { c.fillStyle = pickS(hair); c.beginPath(); c.arc(px, hy - 1.4, 5.1, Math.PI * 0.94, Math.PI * 0.06); c.fill(); }
      }
    }, { aniso: 8 });
    const cmBase = std({ map: crowd, roughness: 0.9 });
    // fans bob up and down, and phone lights twinkle at night
    cmBase.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uCheer = U.uCheer;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uCheer;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
        .replace('#include <map_fragment>', `vec2 seat = vec2(floor(vMapUv.x * 40.0), floor(vMapUv.y * 16.0)); float hs = h21(seat);
          vec2 cuv = vMapUv; cuv.y = (seat.y + clamp(fract(vMapUv.y * 16.0) - max(0.0, sin(uTime * (3.0 + hs * 4.0) + hs * 40.0)) * (0.12 + 0.2 * uCheer) * step(0.5 - 0.45 * uCheer, hs), 0.02, 0.98)) / 16.0;
          diffuseColor *= texture2D(map, cuv);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec2 fc = fract(vec2(vMapUv.x * 40.0, vMapUv.y * 16.0)) - 0.5;
          totalEmissiveRadiance += vec3(3.0, 3.2, 3.6) * step(0.955, h21(seat + floor(uTime * 0.7 + hs * 9.0))) * smoothstep(0.22, 0.05, length(fc)) * uNight;`);
    };
    const cm = floodify(cmBase, { constant: 0.55, key: 'crowd' });
    const steel = floodify(std({ color: 0x8e949b, roughness: 0.5, metalness: 0.5 }), { constant: 0.4 });
    const roofM = floodify(std({ color: 0x9aa0a6, roughness: 0.6, side: THREE.DoubleSide }), { constant: 0.12 });
    const stands = [], frames = [], roofs = [], steps = [], strips2 = [];
    const stand = (cx, cz, yaw, len, rows = 18) => {
      const depth = rows * 0.85, rise = rows * 0.5;
      // real terraces: one upright strip of fans per row, each on its own step
      const strips = [];
      for (let r = 0; r < rows; r++) {
        const p = new THREE.PlaneGeometry(len, 0.98); p.translate(0, 1.6 + r * 0.5 + 0.5, -r * 0.85 - 0.45);
        const uv = p.attributes.uv, v0 = (r * 5 % 16) / 16, sh = (r * 0.37) % 1; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * len / 21 + sh, v0 + uv.getY(i) / 16);
        const st = new THREE.PlaneGeometry(len, 0.85); st.rotateX(-Math.PI / 2); st.translate(0, 1.6 + r * 0.5, -r * 0.85 - 0.42); steps.push([st, cx, cz, yaw]); strips.push(p);
      }
      const g = mergeGeometries(strips);
      const fr = mergeGeometries([box(len, 1.6, depth, 0, 0, -depth / 2), box(len, rise + 1.6, 0.6, 0, 0, -depth - 0.3),
        ...Array.from({ length: Math.max(2, Math.round(len / 14)) + 1 }, (_, k) => box(0.45, rise + 7.5, 0.45, -len / 2 + k * len / Math.max(2, Math.round(len / 14)), 0, -depth - 0.9))]);
      const rf = new THREE.PlaneGeometry(len + 2, depth + 5); rf.rotateX(-Math.PI / 2 - 0.1); rf.translate(0, rise + 8.2, -depth / 2 + 0.5);
      const y = heightAt(cx, cz), nt = Math.max(2, Math.round(len / 14)), tr = [];
      for (let k = 0; k <= nt; k++) { const x = -len / 2 + k * len / nt; tr.push(new THREE.BoxGeometry(0.16, 0.16, depth + 4).rotateX(-0.1).translate(x, rise + 7.2, -depth / 2 + 0.5)); for (let q = 0; q < 5; q++) tr.push(new THREE.BoxGeometry(0.09, 1.3, 0.09).rotateX(q % 2 ? 0.6 : -0.6).translate(x, rise + 7.6 - q * 0.1 + 0.2, -depth * (0.1 + q * 0.2))); }
      const trg = mergeGeometries(tr), ls = new THREE.BoxGeometry(len, 0.08, 0.12).translate(0, rise + 7.35 + (depth + 5) * 0.05, 2.7), fs = new THREE.BoxGeometry(len + 2, 0.7, 0.15).translate(0, rise + 8.0 + (depth + 5) * 0.05, 2.95);
      for (const [geo, list] of [[g, stands], [fr, frames], [trg, frames], [fs, frames], [ls, strips2], [rf, roofs]]) { geo.rotateY(yaw); geo.translate(cx, y, cz); list.push(geo); }
    };
    // main straight (outside): three big stands facing the track
    for (const x of [-250, -80, 90, 260]) stand(x, -(HW + 4 + 5.5), 0, 150, 22);
    // corners
    const roomy = (x, z, len, own) => { for (let q = 0; q < this.n; q += 3) { const w = Math.abs(((q - own + this.n * 1.5) % this.n) - this.n / 2) < 70 ? 4 : 26; if (Math.hypot(x - this.px[q], z - this.pz[q]) < Math.max(this.wl[q], this.wr[q]) + w) return false; } return !(z < 95 && z > -20 && Math.abs(x) < 480); };
    const cs = (i, off, len) => { const d = -(this.wr[i] + off); const x = this.px[i] + this.nx[i] * d, z = this.pz[i] + this.nz[i] * d; if (roomy(x + this.nx[i] * -8, z + this.nz[i] * -8, len, i)) stand(x, z, Math.atan2(this.nx[i], this.nz[i]), len, 16); };
    const csL = (i, off, len) => { const d = this.wl[i] + off; const x = this.px[i] + this.nx[i] * d, z = this.pz[i] + this.nz[i] * d; if (roomy(x + this.nx[i] * 8, z + this.nz[i] * 8, len, i)) stand(x, z, Math.atan2(this.nx[i], this.nz[i]) + Math.PI, len, 16); };
    this._standSpots = { cs, csL };
    const n = this.n;
    if (this.theme.stands) for (const [f, sd, len] of this.theme.stands) (sd > 0 ? csL : cs)(Math.round(n * f), 7, len); else if (!this.theme.walls) { cs(Math.round(n * 0.155), 7, 90); cs(Math.round(n * 0.2), 7, 80); csL(Math.round(n * 0.33), 7, 80); cs(Math.round(n * 0.47), 7, 90); cs(Math.round(n * 0.79), 7, 100); }
    for (const [g, x, z, yaw] of steps) { g.rotateY(yaw); g.translate(x, heightAt(x, z), z); }
    add(mergeGeometries(steps.map((q) => q[0])), floodify(std({ color: 0x6d7278, roughness: 0.9 }), { constant: 0.4 }));
    add(mergeGeometries(stands), cm);
    add(mergeGeometries(frames), steel, { cast: true });
    add(mergeGeometries(roofs), roofM, { cast: true });
    { const sg = mergeGeometries(strips2), c = new Float32Array(sg.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set([2.2, 2.05, 1.8], i); sg.setAttribute('color', new THREE.BufferAttribute(c, 3)); add(sg, this.stripMat, { receive: false }); }

    // ---- start gantry with the five red lights
    const gx = 6;
    add(mergeGeometries([box(0.5, 8.6, 0.5, gx, 0, -(HW + 2.2)), box(0.5, 8.6, 0.5, gx, 0, HW + 1.1), box(0.9, 1.3, HW * 2 + 4.2, gx, 7.4, -0.55), box(0.5, 1.5, 7.2, gx - 0.5, 5.9, 0)]), dark, { cast: true });
    this.startLamps = [];
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x1a0505, emissive: 0xff1408, emissiveIntensity: 0, roughness: 0.4 });
      const g = mergeGeometries([new THREE.SphereGeometry(0.27, 12, 8).translate(gx - 0.82, 6.95, -2.6 + k * 1.3), new THREE.SphereGeometry(0.27, 12, 8).translate(gx - 0.82, 6.3, -2.6 + k * 1.3)]);
      const mesh = new THREE.Mesh(g, m); this.group.add(mesh); this.startLamps.push(m);
    }
    // overhead banner on the gantry
    const bt = canvasTexture(1024, 96, (c) => { c.fillStyle = '#0a1b1e'; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#38d6b4'; c.fillRect(0, 86, 1024, 10); c.fillStyle = '#fff'; c.font = '800 60px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OVERCUT   ' + this.name.toUpperCase(), 512, 46); });
    const bg = new THREE.PlaneGeometry(HW * 2 + 3.6, 1.2); bg.rotateY(-Math.PI / 2); bg.translate(gx - 0.47, 8.05, -0.55);
    add(bg, floodify(std({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.25 }), { constant: 0.5 }));
  }

  _lightTowers(add, std) {
    const poles = [], heads = [], lampPos = [];
    this.lamps = [];
    for (const t of this.towers) {
      const l = Math.hypot(t.ax, t.az), dx = t.ax / l, dz = t.az / l, yaw = Math.atan2(dx, dz);
      const p = new THREE.CylinderGeometry(0.22, 0.42, t.h, 8); p.translate(t.x, t.y + t.h / 2, t.z); poles.push(p);
      const fr = new THREE.BoxGeometry(5.2, 2.6, 0.35); fr.rotateX(0.5); fr.rotateY(yaw); fr.translate(t.x + dx * 0.5, t.y + t.h + 0.6, t.z + dz * 0.5); poles.push(fr);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        const g = new THREE.PlaneGeometry(1.05, 0.95); g.translate((c - 1.5) * 1.25, (r - 0.5) * 1.15, 0.2); g.rotateX(0.5); g.rotateY(yaw);
        g.translate(t.x + dx * 0.5, t.y + t.h + 0.6, t.z + dz * 0.5); heads.push(g);
      }
      const lp = new THREE.Vector3(t.x + dx * 0.8, t.y + t.h + 0.6, t.z + dz * 0.8);
      this.lamps.push(lp); lampPos.push(lp.x, lp.y, lp.z);
    }
    add(mergeGeometries(poles), floodify(std({ color: 0x9aa0a6, roughness: 0.45, metalness: 0.7 }), { constant: 0.15 }), { cast: false });
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0x555a60, toneMapped: true });
    const hm = new THREE.Mesh(mergeGeometries(heads), this.lampMat); hm.matrixAutoUpdate = false; this.group.add(hm);
    // faint beams of light falling from every tower onto the track
    const beams = [];
    for (const t of this.towers) {
      const top = new THREE.Vector3(t.x, t.y + t.h + 0.6, t.z), end = new THREE.Vector3(t.x + t.ax * 0.95, t.y, t.z + t.az * 0.95), len = top.distanceTo(end);
      const g = new THREE.CylinderGeometry(1.6, 9, len, 14, 1, true); g.translate(0, -len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), end.sub(top).normalize())); g.translate(top.x, top.y, top.z); beams.push(g);
    }
    this.beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ vU = uv; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position,1.0); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; uniform float uA; void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float near = smoothstep(4.0, 26.0, length(vV)); gl_FragColor = vec4(vec3(1.0, 0.96, 0.86) * uA * pow(clamp(vU.y, 0.0, 1.0), 2.2) * e * e * near * 20.0, 0.05); }' });
    const bm = new THREE.Mesh(mergeGeometries(beams), this.beamMat); bm.visible = false; bm.matrixAutoUpdate = false; bm.renderOrder = 7; this.group.add(bm);
    // soft glow sprites around each lamp bank
    const gt = canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,250,235,0.55)'); g.addColorStop(0.5, 'rgba(255,240,215,0.12)'); g.addColorStop(1, 'rgba(255,240,210,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    this.glowMat = new THREE.PointsMaterial({ map: gt, size: 7, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, color: 0xfff4dd });
    const pts = new THREE.Points(pg, this.glowMat); pts.frustumCulled = false; pts.renderOrder = 8; this.group.add(pts);
  }

  _backdrop(group) {
    // hazy hills on the horizon so the world doesn't end in a flat line
    const ht = mountains(this.theme);
    const g = new THREE.CylinderGeometry(1900, 1900, 300, 48, 1, true); g.translate(-10, 128, 190);
    this.hillMat = new THREE.MeshBasicMaterial({ map: ht, transparent: true, side: THREE.BackSide, depthWrite: false, fog: true, color: 0xffffff });
    const m = new THREE.Mesh(g, this.hillMat); m.renderOrder = -5; m.matrixAutoUpdate = false; group.add(m);
  }

  // remove the current circuit from the scene and free its memory (shared photo textures are kept)
  dispose() {
    if (!this.group) return;
    const keep = new Set(Object.values(this._tex));
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const k of ['map', 'emissiveMap']) { const t = o.material[k]; if (t && !keep.has(t)) t.dispose(); } o.material.dispose(); } });
    this.group.removeFromParent(); this.group = null;
  }

  // called when the time of day changes
  setNight(nf, sunTint) {
    this.lampMat.color.setRGB(0.3 + nf * 14, 0.31 + nf * 13.4, 0.33 + nf * 12);
    this.glowMat.opacity = nf * 0.26;
    this.night = nf;
    this.boardMat.emissiveIntensity = nf * 0.5;
    this.pitMat.emissiveIntensity = 0.05 + nf * 0.6;
    this.garageMat.emissiveIntensity = 0.3 + nf * 0.25; this.stripMat.color.setScalar(0.75 + nf * 1.6); this.glassMat.emissiveIntensity = 0.04 + nf * 0.85; this.screenMat.color.setScalar(0.95 + nf * 0.35);
    if (this.cityMat) { this.cityMat.emissiveIntensity = nf * 1.15; this.topsMat.color.setScalar(0.35 + nf); if (this.wheelMat) this.wheelMat.color.setScalar(0.45 + nf * 1.1); }
    this.hillMat.color.copy(sunTint);
    if (this.harbourMat) this.harbourMat.color.setScalar(0.35 + nf * 1.9); if (this.tubeMat) this.tubeMat.color.setScalar(0.7 + nf * 2.6);
  }
}
