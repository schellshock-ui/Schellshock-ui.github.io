// Broadcast graphics: timing tower, race control strip, lap and sector timing, dash, radio, track map.
import { TEAMS, COMPOUNDS, CAR } from './config.js';
import { TEMP } from './physics.js';
import { summary, NAMES } from './damage.js';

const $ = (id) => document.getElementById(id);
export const fmtTime = (t) => { if (!t || t <= 0) return '-:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
const code = (name) => (name === 'YOU' ? 'YOU' : name.split(' ').pop().slice(0, 3).toUpperCase());
const ROWS = 7;
// the car from above, every part its own shape
const shapes = (big) => `<svg viewBox="0 0 60 118" aria-hidden="true"><g data-k="fwl"><path d="M4 8h23v7H8l-4 4z"/></g><g data-k="fwr"><path d="M56 8H33v7h19l4 4z"/></g><path class="b" d="M27 6h6l3 34h-12z"/><g data-k="s0"><path d="M24 26l-11 3v2l11 2z"/></g><g data-k="s1"><path d="M36 26l11 3v2l-11 2z"/></g><g data-k="floor"><path d="M14 46h32l4 40H10z"/></g><g data-k="pl"><path d="M23 48c-9 2-8 20-3 34l4 2z"/></g><g data-k="pr"><path d="M37 48c9 2 8 20 3 34l-4 2z"/></g><path class="b" d="M24 38h12l2 30H22z"/><g data-k="eng"><path d="M24 66h12l-1 18H25z"/></g><g data-k="gear"><path d="M26 85h8l-1 17h-6z"/></g><g data-k="s2"><path d="M26 90l-12 1v3l12 1z"/></g><g data-k="s3"><path d="M34 90l12 1v3l-12 1z"/></g><g data-k="rw"><path d="M13 104h34v8H13z"/></g><g data-t="0"><rect x="3" y="21" width="10" height="19" rx="2"/></g><g data-t="1"><rect x="47" y="21" width="10" height="19" rx="2"/></g><g data-t="2"><rect x="1" y="82" width="13" height="21" rx="2"/></g><g data-t="3"><rect x="46" y="82" width="13" height="21" rx="2"/></g></svg>`;
const hurtCol = (v) => (v < 0.08 ? '#2b5f58' : v < 0.3 ? '#e8d13a' : v < 0.6 ? '#f08a24' : '#e5322d'), tempCol = (t, o) => (t < o - 26 ? '#3f8cff' : t < o - 12 ? '#39c3e6' : t <= o + 14 ? '#2fd07a' : t < o + 28 ? '#f2c12e' : '#e5322d');

export class Hud {
  constructor(track) {
    this.track = track; this.units = 'km/h';
    this.rows = Array.from({ length: ROWS }, () => { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = '<b></b><i></i><span></span><em></em><u></u>'; $('tower').appendChild(r); return r; });
    this.revs = Array.from({ length: 15 }, () => { const s = document.createElement('i'); $('revs').appendChild(s); return s; });
    this.lightEls = Array.from($('lights').children); this._t = 0; this._msgT = 0; this._rev = -1; this._radT = 0; this._radQ = [];
    this._buildMap(); $('carIco').innerHTML = shapes(); $('cpCar').innerHTML = shapes(1); this.ico = ['carIco', 'cpCar'].map((id) => ({ k: [...$(id).querySelectorAll('[data-k]')], t: [...$(id).querySelectorAll('[data-t]')] })); this.cpT = 0;
  }
  // the car status page: opens by itself after a hit, or when you ask
  status(sec = 9, auto) { if (auto && this.cpT > 0) return; this.cpT = this.cpT > 0 && sec === 9 && !auto ? 0 : sec; $('carp').className = this.cpT > 0 ? auto ? 'show auto' : 'show' : ''; document.body.classList.toggle('carp', !!auto && this.cpT > 0); }
  _car(p, race, dt) {
    const o = TEMP[p.compound], P = p.parts, open = this.cpT > 0; if (open && (this.cpT -= dt) <= 0) { $('carp').className = ''; document.body.classList.remove('carp'); }
    const mean = (p.tw[0] + p.tw[1] + p.tw[2] + p.tw[3]) / 4 || 1, wear = (i) => Math.min(1, p.wear * p.tw[i] / mean);
    for (const q of open ? this.ico : [this.ico[0]]) { for (const e of q.k) { const v = P[e.dataset.k], c = hurtCol(e.dataset.k === 'fwl' && p.brk & 129 || e.dataset.k === 'fwr' && p.brk & 257 || e.dataset.k === 'rw' && p.brk & 2 ? 1 : v); if (e._c !== c) { e._c = c; e.style.fill = c; } } q.t.forEach((e, i) => { const c = p.tt ? tempCol(p.tt[i], o) : wear(i) > 0.7 ? '#e5322d' : '#2fd07a'; if (e._c !== c) { e._c = c; e.style.fill = c; } }); }
    if (!open) return; const F = this.units === 'mph', T = (c) => Math.round(F ? c * 1.8 + 32 : c) + '\u00b0';
    for (let i = 0; i < 4; i++) $('cpT' + i).innerHTML = `<b>${Math.round((1 - wear(i)) * 100)}%</b>${p.tt ? `<i>${T(p.tt[i])}</i>` : ''}`;
    const q = summary(P), rows = Object.entries(q).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 4), fix = race.fixTime(p);
    $('cpList').innerHTML = (rows.length ? rows.map(([k, v]) => `<div><span>${NAMES[k]}</span><u><i style="width:${Math.round((1 - v) * 100)}%;background:${hurtCol(v)}"></i></u></div>`).join('') : '<div class="ok">No damage</div>') + (p.flat > 0.15 ? '<div class="ok">Flat spotted tire</div>' : '');
    $('cpFoot').textContent = `Fuel ${p.fuel.toFixed(0)} kg   Engine ${T(p.engT)}${fix && !race.solo && !p.retired ? `   Repairs +${fix.toFixed(1)} s` : ''}`;
  }

  _buildMap() {
    const t = this.track, c = $('map'), S = c.width; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.px[i]); x1 = Math.max(x1, t.px[i]); z0 = Math.min(z0, t.pz[i]); z1 = Math.max(z1, t.pz[i]); }
    const H = c.height, sc = Math.min((S - 20) / (x1 - x0), (H - 20) / (z1 - z0)), ox = (S - (x1 - x0) * sc) / 2, oy = (H - (z1 - z0) * sc) / 2;
    this.mx = (x) => ox + (x - x0) * sc; this.mz = (z) => oy + (z1 - z) * sc;
    const bg = document.createElement('canvas'); bg.width = S; bg.height = H; const g = bg.getContext('2d'); g.lineJoin = g.lineCap = 'round';
    const path = (a, b) => { g.beginPath(); for (let i = a; i <= b; i += 2) { const j = i % t.n; if (i === a) g.moveTo(this.mx(t.px[j]), this.mz(t.pz[j])); else g.lineTo(this.mx(t.px[j]), this.mz(t.pz[j])); } g.stroke(); };
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 8; path(0, t.n); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; path(0, t.n);
    g.strokeStyle = '#38d6b4'; g.lineWidth = 3; for (const z of t.drs) path(z.from, z.to < z.from ? z.to + t.n : z.to);
    g.fillStyle = '#fff'; g.fillRect(this.mx(0) - 1.5, this.mz(0) - 7, 3, 14); this.mapBg = bg; this.mapCtx = c.getContext('2d');
  }

  lights(n, visible) { $('lights').classList.toggle('show', visible); for (let i = 0; i < 5; i++) this.lightEls[i].classList.toggle('on', i < n); }

  // race control strip: one short line at the top of the screen
  message(text, ms = 2400, cls = '') { const m = $('msg'); m.textContent = text; m.className = 'show ' + cls; this._msgT = ms / 1000; }
  flag(kind) { const f = $('flag'); f.className = kind || ''; f.textContent = { red: 'Red flag', form: 'Formation lap, tap or press A to skip', punct: 'Puncture, box this lap', yellow: 'Yellow flag', sc: 'Safety car', scin: 'Safety car in this lap', blue: 'Blue flag, let them by' }[kind] || ''; }
  radio(who, text, kind = 'rival') { if (this._radT > 0.6 && this._radQ.length < 2) { this._radQ.push([who, text, kind]); return; } $('radioWho').textContent = who; $('radioTxt').textContent = text; $('radio').className = 'show ' + kind; this._radT = Math.max(3, text.length * 0.06); if (this.onRadio) this.onRadio(text, kind); }
  // an answer you asked for replaces whatever is on screen
  answer(who, text) { this._radT = 0; this._radQ = []; this.radio(who, text, 'eng'); }
  clear() { this._radQ = []; this._radT = 0; this._msgT = 0; $('radio').className = ''; $('msg').className = ''; this.flag(null); this._rev = -1; for (const s of ['s1', 's2', 's3']) $(s).className = ''; $('delta').textContent = ''; }

  sectors(p) { const c = p.secCol || ['', '', '']; for (let i = 0; i < 3; i++) $('s' + (i + 1)).className = c[i]; }

  update(race, dt, fps, delta) {
    if (this._radT > 0) { this._radT -= dt; if (this._radT <= 0) { $('radio').classList.remove('show'); const n = this._radQ.shift(); if (n) this.radio(...n); } }
    if (this._msgT > 0) { this._msgT -= dt; if (this._msgT <= 0) $('msg').className = ''; }
    const p = race.player, lit = Math.round(Math.min(1, Math.max(0, (p.rpm - 7000) / (CAR.redline - 7200))) * 15);
    if (lit !== this._rev) { for (let i = 0; i < 15; i++) this.revs[i].className = i < lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; this._rev = lit; }
    this._t -= dt; if (this._t > 0) return; this._t = 0.08;
    const mph = this.units === 'mph', o = race.order;
    $('gear').textContent = p.u < -0.5 ? 'R' : p.gear; $('speed').textContent = Math.round(Math.abs(p.u) * (mph ? 2.237 : 3.6)); $('unit').textContent = mph ? 'MPH' : 'KM/H';
    $('ersFill').style.transform = `scaleX(${p.battery.toFixed(3)})`; $('ers').classList.toggle('use', p.boosting); $('ersCell').dataset.m = p.mode; $('ersMode').textContent = p.boosting ? 'Boost' : ['Save', 'Balanced', 'Attack'][p.mode];
    { const st = p.drsOn ? 'on' : p.drsOk >= 0 ? 'ok' : ''; $('drsLamp').className = st; $('drsBtn').classList.toggle('live', p.drsOn); $('drsBtn').classList.toggle('ok', !!p.drsReady && !p.drsOn); }
    const cp = COMPOUNDS[p.compound]; $('tyreLbl').textContent = cp.label; $('tyreLbl').style.color = $('tyreLbl').style.borderColor = cp.color; $('tyrePct').textContent = Math.round((1 - p.wear) * 100) + '%'; $('tyrePct').classList.toggle('low', p.wear > 0.65);
    this._car(p, race, 0.08);
    $('pitBtn').classList.toggle('on', p.pitRequest || p.autoPit); $('boostBtn').classList.toggle('live', p.boosting);
    $('fps').textContent = fps || '';
    // ---- tower
    $('tl').hidden = race.solo;
    if (!race.solo) {
      $('lap').textContent = `Lap ${Math.min(race.laps, Math.max(1, p.lap + 1))} / ${race.laps}`; const w = race.rain > 0.05 || race.track.wet > 0.05; $('wx').hidden = !w; if (w) $('wx').textContent = Math.round(race.track.wet * 100) + '%'; $('wx').classList.toggle('falling', race.rain > 0.05);
      const n = Math.min(ROWS, o.length), me = p.pos - 1; let start = Math.max(0, Math.min(o.length - n, me - 3));
      for (let r = 0; r < ROWS; r++) {
        const row = this.rows[r], c = o[r === 0 && start > 0 ? 0 : start + r]; row.hidden = r >= n; if (r >= n) continue; const ch = row.children, cc = COMPOUNDS[c.compound];
        ch[0].textContent = c.pos; ch[1].style.background = c === p && this.custom ? this.custom.c1 : TEAMS[c.team].c1; ch[2].textContent = code(c.name); if (c.pen) { const x = document.createElement('sup'); x.textContent = '+' + c.pen; ch[2].appendChild(x); }
        const gap = (c.dist - p.dist) / Math.max(25, Math.abs(p.u)); ch[3].textContent = c.retired ? 'OUT' : c.inPit ? 'PIT' : c === p ? '' : (gap > 0 ? '-' : '+') + Math.min(99.9, Math.abs(gap)).toFixed(1); ch[4].textContent = cc.label; ch[4].style.color = cc.color;
        row.className = 'row' + (c === p ? ' me' : '') + (c.name === this.rival ? ' rv' : '') + (c.retired ? ' out' : '') + (r === 0 && start > 0 ? ' lead' : '');
      }
    }
    // ---- lap clock
    const live = p.lap >= 0 && !p.finished ? race.raceTime - p.lapStart : 0; $('clockNow').textContent = p.lap < 0 ? (race.solo ? 'Out lap' : '0:00.0') : `${Math.floor(live / 60)}:${(live % 60).toFixed(1).padStart(4, '0')}`;
    $('lastLap').textContent = fmtTime(p.lastLap); $('bestLap').textContent = fmtTime(p.bestLap);
    const d = $('delta'); if (delta === null || delta === undefined || p.lap < 0) d.textContent = ''; else { d.textContent = (delta < 0 ? '-' : '+') + Math.abs(delta).toFixed(2); d.className = delta < 0 ? 'up' : 'down'; }
    // ---- map
    const g = this.mapCtx, S = this.mapBg; g.clearRect(0, 0, S.width, S.height); g.drawImage(S, 0, 0);
    const dot = (x, z, r, f, s) => { g.beginPath(); g.arc(this.mx(x), this.mz(z), r, 0, 7); g.fillStyle = f; g.fill(); if (s) { g.strokeStyle = s; g.lineWidth = 1.5; g.stroke(); } };
    if (this.track.yellow) { const i = this.track.yellow.idx; dot(this.track.px[i], this.track.pz[i], 9, 'rgba(255,210,26,.85)'); }
    for (const c of o) if (c !== p && !c.removed) dot(c.x, c.z, c.name === this.rival ? 5 : 3.6, c.name === this.rival ? '#e8a05c' : TEAMS[c.team].c1, 'rgba(0,0,0,.6)');
    dot(p.x, p.z, 6, '#38d6b4', '#03201a');
  }
}
