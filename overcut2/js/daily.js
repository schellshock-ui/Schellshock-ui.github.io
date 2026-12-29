// Track of the day: everyone gets the same circuit, weather and car, and three laps to set a time.
import { rng } from './shared.js';
import { CIRCUITS } from './track.js';

const NAMES = ['M. van Dijk', 'L. Marchetti', 'A. Lindqvist', 'J. Whitlock', 'E. Brennan', 'F. Almeida', 'C. Ashworth', 'B. Lorenz', 'H. Sorensen', 'G. Ferrand'];
export const today = () => new Date().toISOString().slice(0, 10);
const seedOf = (d) => [...d].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619)) >>> 0, 2166136261);
export function dailyFor(d = today()) {
  const day = Math.floor(Date.parse(d + 'T00:00:00Z') / 864e5), R = rng(seedOf(d)), n = CIRCUITS.length, block = Math.floor(day / n), S = rng(block * 7919 + 17), bag = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(S() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }      // every circuit once before any repeats
  const k = bag[day % n], wx = R() < 0.72 ? 'Dry' : R() < 0.75 ? 'Rain' : 'Fog', time = CIRCUITS[k].city === 'neon' ? 21.5 : [9.5, 13, 15.5, 17.6, 18.6, 21.5][Math.floor(R() * 6)];
  return { id: 'daily', date: d, daily: true, t: 'Track of the day', track: k, time, weather: wx, laps: 3, solo: true, tyre: wx === 'Rain' ? 'inter' : 'soft', noPit: true };
}
// times by the professionals, so there is always somebody to chase. ref is one simulated lap on today's track.
export const pros = (d, ref) => { const R = rng(seedOf(d) ^ 77); return NAMES.map((n, i) => ({ n, t: ref * (0.992 + i * 0.0072 + R() * 0.004), pro: true })); };

// shared times live in laps/<your id>: one line per person, only ever today's best
export class Board {
  constructor() { this.db = null; this.rows = []; this.state = 'off'; }
  async start() {
    try { if (!window.claude || !window.claude.use) return; const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; this.db = db; this.id = id; this.state = 'read'; await this.load(); } catch (e) { /* signed out: the pros and your own time still show */ }
  }
  async load() {
    if (!this.db) return; const d = today(); try { const s = await this.db.collection('laps').where('d', '==', d).get(); this.rows = s.docs.map((q) => ({ id: q.id, ...q.data() })).filter((r) => typeof r.n === 'string' && r.t > 20 && r.t < 400).map((r) => ({ n: r.n.slice(0, 12), t: +r.t, mine: r.id === this.id })); this.date = d; } catch (e) { /* offline */ }
    if (this.onRows) this.onRows();
  }
  async post(name, t, track) { if (!this.db) return false; try { await this.db.doc('laps/' + this.id).set({ d: today(), t: Math.round(t * 1000) / 1000, n: name.slice(0, 12), k: track }); this.state = 'write'; await this.load(); return true; } catch (e) { this.state = 'refused'; return false; } }
}
