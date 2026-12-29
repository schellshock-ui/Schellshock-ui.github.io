// Race recorder: 12 snapshots a second for every car, kept for the last five minutes.
import { heightAt } from './track.js';

const HZ = 12, SECONDS = 300, F = 12, CARS = 20;

export class Replay {
  constructor() { this.cap = HZ * SECONDS; this.buf = new Float32Array(this.cap * CARS * F); this.wet = new Float32Array(this.cap * 3); this.reset(); }
  reset() { this.n = 0; this.t = 0; }
  get length() { return Math.min(this.n, this.cap) / HZ; }

  // seconds since the oldest kept frame, for bookmarking a moment
  get frame() { return this.n; }
  timeOf(frame) { return (frame - (this.n - Math.min(this.n, this.cap))) / HZ; }

  record(dt, race) {
    this.t += dt; if (this.t < 1 / HZ) return; this.t -= 1 / HZ;
    const f = this.n++ % this.cap;
    race.cars.forEach((c, k) => { this.buf.set([c.x, c.z, c.psi, c.u, c.steer, c.brake, c.surface, c.removed ? -1 : c.brk, c.crush.reduce((a, x) => a * 16 + Math.round(x * 15), 0), c.hop, c.tumble, c.drs], (f * CARS + k) * F); });
    this.wet[f * 3] = race.rain; this.wet[f * 3 + 1] = race.track.wet; this.wet[f * 3 + 2] = race.clock || 0;
  }

  // write the state at time s (seconds from the oldest kept frame) into the cars
  apply(s, race, dt) {
    const total = Math.min(this.n, this.cap), first = this.n - total;
    const x = Math.min(total - 1.001, Math.max(0, s * HZ)), i = Math.floor(x), t = x - i;
    const a = (first + i) % this.cap, b = (first + i + 1) % this.cap, B = this.buf;
    race.cars.forEach((c, k) => {
      const p = (a * CARS + k) * F, q = (b * CARS + k) * F, far = Math.hypot(B[q] - B[p], B[q + 1] - B[p + 1]) > 25;
      const m = far ? 0 : t, L = (o) => B[p + o] + (B[q + o] - B[p + o]) * m;
      c.x = L(0); c.z = L(1); c.psi = L(2); c.u = L(3); c.v = 0; c.steer = L(4); c.brake = B[p + 5]; c.surface = B[p + 6];
      c.removed = B[p + 7] < 0; c.brk = Math.max(0, B[p + 7]); { let v = B[p + 8]; for (let i = 3; i >= 0; i--) { c.crush[i] = (v % 16) / 15; v = Math.floor(v / 16); } } c.hop = L(9); c.tumble = L(10); c.drs = L(11);
      c.wheelSpin += c.u / 0.345 * dt; c.slip = 0; c.lockF = 0; c.spinR = 0; c.hit = 0;
      const tr = race.track, lost = Math.hypot(c.x - tr.px[c.idx], c.z - tr.pz[c.idx]) > 45;      // jumped along the bar: search the whole lap
      tr.locate(c.x, c.z, lost ? -1 : c.idx, _o); c.idx = _o.i; c.d = _o.d;
      c.y = heightAt(c.x, c.z, c.idx);
      const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
      c.slopeF = (heightAt(c.x + fx * 2, c.z + fz * 2, c.idx) - c.y) / 2; c.slopeS = (heightAt(c.x + fz * 1.5, c.z - fx * 1.5, c.idx) - c.y) / 1.5;
    });
    race.rain = this.wet[a * 3]; race.track.wet = this.wet[a * 3 + 1]; race.clock = this.wet[a * 3 + 2];
  }
}
const _o = {};
