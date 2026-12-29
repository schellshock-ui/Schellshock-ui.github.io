// Real hills: a smooth height map grown around the road, so every circuit can climb, dip and pass over itself.
import { clamp, lerp, smooth } from './shared.js';

const X0 = -1080, Z0 = -520, CELL = 6, NX = 361, NZ = 241;

export class Relief {
  // py: wanted height of the road at each sample, skip: samples that ride on a bridge and leave the ground alone
  constructor(track, py, skip) {
    const h = this.h = new Float32Array(NX * NZ), dm = this.dm = new Float32Array(NX * NZ), T = track.theme, { n } = track;
    const sx = [], sz = [], sy = [], sr = []; for (let i = 0; i < n; i += 3) if (!skip[i]) { sx.push(track.px[i]); sz.push(track.pz[i]); sy.push(py[i]); sr.push(Math.max(track.wl[i], track.wr[i]) + 3); }
    const m = sx.length, X = Float32Array.from(sx), Z = Float32Array.from(sz), Y = Float32Array.from(sy), R = Float32Array.from(sr), mt = T.mount || [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL; let w = 0, s = 0, d0 = 1e9;
      for (let k = 0; k < m; k++) { const dx = x - X[k], dz = z - Z[k], d2 = dx * dx + dz * dz; if (d2 > 250000 && w > 0) continue; const d = Math.sqrt(d2), e = Math.max(0, d - Math.min(R[k], 15)) + 1.5; if (d < d0) d0 = d; const q = 1 / (e * e * e * e); w += q; s += q * Y[k]; }
      let y = s / w, far = smooth(26, 190, d0); for (const [a, b, H, r] of mt) { const q = ((x - a) ** 2 + (z - b) ** 2) / (r * r); if (q < 6) y += H * Math.exp(-q) * far; }
      y *= Math.max(smooth(66, 112, z), smooth(482, 545, Math.abs(x)));                       // pits, paddock and grandstands stand on level ground
      y = lerp(y, -7, track.seaAt(x, z, d0)); h[j * NX + i] = y; dm[j * NX + i] = d0;
    }
  }
  // quadratic b-spline: smooth slopes, so cars never feel the grid
  at(x, z, a = this.h) {
    const u = clamp((x - X0) / CELL, 1, NX - 2.01), v = clamp((z - Z0) / CELL, 1, NZ - 2.01), i = Math.round(u), j = Math.round(v), p = u - i, q = v - j;
    const a0 = 0.5 * (0.5 - p) * (0.5 - p), a2 = 0.5 * (0.5 + p) * (0.5 + p), a1 = 1 - a0 - a2, b0 = 0.5 * (0.5 - q) * (0.5 - q), b2 = 0.5 * (0.5 + q) * (0.5 + q), b1 = 1 - b0 - b2;
    let k = (j - 1) * NX + i, s = b0 * (a0 * a[k - 1] + a1 * a[k] + a2 * a[k + 1]); k += NX; s += b1 * (a0 * a[k - 1] + a1 * a[k] + a2 * a[k + 1]); k += NX; return s + b2 * (a0 * a[k - 1] + a1 * a[k] + a2 * a[k + 1]);
  }
  dist(x, z) { return this.at(x, z, this.dm); }
}
