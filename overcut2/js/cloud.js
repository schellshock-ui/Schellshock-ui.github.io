// Keeps your progress in two places: this device, and a private copy in your own Claude account that nobody else can read.
export class Cloud {
  constructor(get, apply, status) { this.get = get; this.apply = apply; this.status = status; this.ready = false; this.dirty = false; this.busy = false; this.state = 'device'; }
  // hadLocal: this device already had a save when the game opened
  async start(hadLocal) {
    try {
      if (!window.claude || !window.claude.use) return; const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
      this.owner = await user.isOwner(); const id = await user.id(); if (!id) return; this.doc = db.doc(`data/users/${id}/save`);
      const snap = await this.doc.get(); if (!snap.exists && snap.metadata && snap.metadata.fromCache) return;            // offline: we do not know what is stored, so leave it alone
      const d = snap.exists ? snap.data() : null, mine = this.get(); this.ready = true; this._set('cloud');
      if (d && d.j && (!hadLocal || (d.t || 0) > (mine.stamp || 0))) { let s = null; try { s = JSON.parse(d.j); } catch (e) { /* damaged copy: keep the local one */ } if (s) { this.apply(s); return; } }
      this.push();
    } catch (e) { /* signed out or offline: the device copy still works */ } finally { this.known = true; this.status(this.state); if (this.after) this.after(); }
  }
  _set(s) { if (this.state !== s) { this.state = s; this.status(s); } }
  push() { this.dirty = true; if (!this.ready || this.timer) return; this.timer = setTimeout(() => { this.timer = 0; this._send(); }, 700); }
  async _send() {
    if (this.busy || !this.dirty) return; this.busy = true; this.dirty = false;
    try { const s = this.get(); await this.doc.set({ t: s.stamp || 0, v: 1, j: JSON.stringify(s) }); this._set('cloud'); this.fails = 0; } catch (e) { this.dirty = true; this._set('device'); this.fails = (this.fails || 0) + 1; }
    this.busy = false; if (this.dirty && this.fails < 6) setTimeout(() => this._send(), 4000 * (this.fails || 1));
  }
}
