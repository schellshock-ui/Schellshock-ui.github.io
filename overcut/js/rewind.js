// Flashback: a snapshot of the whole race twice a second, so you can go back before a mistake and drive on from there.
const EVERY = 0.5, KEEP = 32, SKIP = new Set(['track', 'all', 'cars', 'player', 'events', 'entries', 'diff']), TRACK = ['wet', 'dry', 'rubber', 'shower', 'yellow'];
export class Rewind {
  constructor() { this.reset(); }
  reset() { this.list = []; this.t = 0; }
  // plain copies; a car inside the data is stored as its number
  _copy(v, cars) { if (v === null || typeof v !== 'object') return v; const k = cars.indexOf(v); if (k >= 0) return { __car: k }; if (Array.isArray(v)) return v.map((x) => this._copy(x, cars)); const o = {}; for (const q in v) if (typeof v[q] !== 'function') o[q] = this._copy(v[q], cars); return o; }
  _back(v, cars) { if (v === null || typeof v !== 'object') return v; if (v.__car !== undefined) return cars[v.__car]; if (Array.isArray(v)) return v.map((x) => this._back(x, cars)); const o = {}; for (const q in v) o[q] = this._back(v[q], cars); return o; }
  take(race, extra) {
    const cars = race.cars, r = {}, tr = {}; for (const k in race) if (!SKIP.has(k)) r[k] = this._copy(race[k], cars); for (const k of TRACK) tr[k] = this._copy(race.track[k], cars);
    return { at: race.raceTime, cars: cars.map((c) => { const o = {}; for (const k in c) o[k] = this._copy(c[k], cars); return o; }), r, tr, extra: { ...extra } };
  }
  tick(dt, race, extra) { this.t += dt; if (this.t < EVERY) return; this.t = 0; this.list.push(this.take(race, extra())); if (this.list.length > KEEP) this.list.shift(); }
  put(s, race) {
    const cars = race.cars; cars.forEach((c, i) => { for (const k in c) if (!(k in s.cars[i])) delete c[k]; for (const k in s.cars[i]) c[k] = this._back(s.cars[i][k], cars); });
    for (const k in race) if (!SKIP.has(k) && !(k in s.r) && typeof race[k] !== 'function') delete race[k]; for (const k in s.r) race[k] = this._back(s.r[k], cars); for (const k of TRACK) race.track[k] = this._back(s.tr[k], cars); race.track.haz = race.haz; race.events.length = 0;
  }
  // newest snapshot at least `ago` seconds before `now`
  find(now, ago) { let b = null; for (const s of this.list) if (s.at <= now - ago) b = s; return b || this.list[0] || null; }
  cut(s) { this.list = this.list.filter((q) => q.at <= s.at); this.t = 0; }
}
