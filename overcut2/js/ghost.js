// Best laps per circuit and weather, kept in this browser, so you can race your own ghost.
const HZ = 10;
export class Ghost {
  constructor() { this.key = ''; this.best = null; this.cur = []; }
  open(track, wet, src = 'mine') { this.track = track; this.wet = wet; this.src = src; this.fkey = `apexgp.friend.${track}.${wet ? 'wet' : 'dry'}`; this.friend = null; try { this.friend = JSON.parse(localStorage.getItem(this.fkey) || 'null'); } catch (e) { /* none */ } this.key = `apexgp.ghost.${track}.${wet ? 'wet' : 'dry'}`; this.best = null; try { this.best = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { /* none */ } this.cur = []; }
  restart() { this.cur = []; }
  record(t, c) { if (t >= 0 && this.cur.length / 5 <= t * HZ) this.cur.push(+c.x.toFixed(2), +c.z.toFixed(2), +c.psi.toFixed(3), +c.steer.toFixed(2), c.idx); }
  finish(t) { const rec = !this.best || t < this.best.t; if (rec && this.cur.length > 100) { this.best = { t, d: this.cur.slice() }; try { localStorage.setItem(this.key, JSON.stringify(this.best)); } catch (e) { /* storage full or off */ } } this.cur = []; return rec; }
  get show() { return this.src === 'friend' && this.friend ? this.friend : this.best; }
  at(t) { if (!this.show) return null; const d = this.show.d, n = d.length / 5, x = t * HZ, i = Math.floor(x), f = x - i; if (i < 0 || i >= n - 1) return null; const L = (k) => d[i * 5 + k] + (d[i * 5 + 5 + k] - d[i * 5 + k]) * f; let a = d[i * 5 + 7] - d[i * 5 + 2]; a = Math.atan2(Math.sin(a), Math.cos(a)); return { x: L(0), z: L(1), psi: d[i * 5 + 2] + a * f, steer: L(3) }; }
  // seconds gained (-) or lost (+) against the best lap at this point of the track
  delta(t, idx) { if (!this.show) return null; const d = this.show.d, n = d.length / 5; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m * 5 + 4] < idx) lo = m + 1; else hi = m; } return Math.abs(d[lo * 5 + 4] - idx) > 60 ? null : t - lo / HZ; }

  // a lap as text you can send to a friend: five samples a second packed into base64
  code() {
    if (!this.best) return null; const d = this.best.d, n = Math.floor(d.length / 10), b = new DataView(new ArrayBuffer(8 + n * 9)); b.setUint8(0, 1); b.setUint8(1, this.track * 2 + (this.wet ? 1 : 0)); b.setFloat32(2, this.best.t); b.setUint16(6, n);
    for (let i = 0; i < n; i++) { const o = i * 10, p = 8 + i * 9, a = Math.atan2(Math.sin(d[o + 2]), Math.cos(d[o + 2])); b.setInt16(p, Math.round(d[o] * 20)); b.setInt16(p + 2, Math.round(d[o + 1] * 20)); b.setInt16(p + 4, Math.round(a * 10000)); b.setInt8(p + 6, Math.round(d[o + 3] * 200)); b.setUint16(p + 7, d[o + 4]); }
    let s = ''; const u = new Uint8Array(b.buffer); for (const x of u) s += String.fromCharCode(x); return 'OVERCUT-' + btoa(s);
  }
  load(text) {
    try {
      const m = /OVERCUT-([A-Za-z0-9+/=\s]+)/.exec(text); if (!m) return null; const s = atob(m[1].replace(/\s/g, '')), u = Uint8Array.from(s, (x) => x.charCodeAt(0)), b = new DataView(u.buffer), n = b.getUint16(6), k = b.getUint8(1), t = b.getFloat32(2);
      if (b.getUint8(0) !== 1 || u.length < 8 + n * 9 || n < 20 || !(t > 10 && t < 600) || k > 31) return null; const d = [], q = (i) => { const p = 8 + i * 9; return [b.getInt16(p) / 20, b.getInt16(p + 2) / 20, b.getInt16(p + 4) / 10000, b.getInt8(p + 6) / 200, b.getUint16(p + 7)]; };
      for (let i = 0; i < n; i++) { const a = q(i), c = q(Math.min(n - 1, i + 1)); let e = c[2] - a[2]; e = Math.atan2(Math.sin(e), Math.cos(e)); d.push(...a, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, a[2] + e / 2, (a[3] + c[3]) / 2, c[4] < a[4] ? a[4] : Math.round((a[4] + c[4]) / 2)); }
      const r = { t, d }, track = k >> 1, wet = k % 2 === 1; try { localStorage.setItem(`apexgp.friend.${track}.${wet ? 'wet' : 'dry'}`, JSON.stringify(r)); } catch (e) { /* storage off */ } if (track === this.track && wet === this.wet) this.friend = r; return { track, wet, t };
    } catch (e) { return null; }
  }
}
