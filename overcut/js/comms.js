// Radio menu: ask the engineer anything with the D-pad, a tap or the keyboard. The race keeps running behind it.
const TYRES = [['soft', 'Soft', '#ff3b4e'], ['medium', 'Medium', '#ffd12e'], ['hard', 'Hard', '#f2f5f4'], ['inter', 'Intermediate', '#38c172'], ['wet', 'Full wet', '#3aa0ff']];
const MENU = [
  ['Race', [['leader', 'Who is leading?'], ['gaps', 'Gap ahead and behind'], ['fastest', 'Who is fastest?'], ['laps', 'Laps left'], ['mate', 'Where is my teammate?'], ['rival', 'Where is my rival?'], ['trouble', 'Crashes or penalties?']]],
  ['Car', [['tyres', 'How are my tyres?'], ['status', 'Show the car status'], ['temps', 'How are the tire temps?'], ['damage', 'How bad is the damage?'], ['battery', 'How is the battery?'], ['lap', 'How was my last lap?'], ['losing', 'Where am I losing time?']]],
  ['Plan', [['pit', 'Should I pit?'], ['rejoin', 'Where would I come out?'], ['others', 'What tyres are others on?'], ['rain', 'Is it going to rain?'], ['push', 'Push or save?']]],
  ['Tyres', [...TYRES.map(([k, n]) => ['t:' + k, n]), ['nose', ''], ['box', '']]],
  ['Extras', [['pep', 'Give me a pep talk'], ['less', 'Talk to me less'], ['more', 'Talk to me more']]],
];
const SOLO = new Set(['fastest', 'laps', 'tyres', 'status', 'temps', 'damage', 'battery', 'lap', 'losing', 'rain', 'pep', 'less', 'more']);
export class Comms {
  constructor(el, onPick) {
    this.el = el; this.onPick = onPick; this.open = false; this.tab = 0; this.at = 0; this.t = 0; this.flash = 0;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest('[data-i],[data-t],[data-x]'); if (!b) return; this.t = 7; if (b.dataset.x) this.close(); else if (b.dataset.t) { this.tab = this.tabs[+b.dataset.t].k; this.at = 0; this.draw(); } else { this.at = +b.dataset.i; this.pick(); } });
  }
  show(race) { this.race = race; this.open = true; this.t = 7; this.at = 0; if (!this.list().length) this.tab = 0; this.draw(); }
  close() { this.open = false; this.el.className = ''; document.body.classList.remove('talk'); }
  get tabs() { return MENU.map(([n], k) => ({ n, k })).filter(({ k }) => this.items(k).length); }
  items(k) { return MENU[k][1].filter(([id]) => (!this.race || !this.race.solo || SOLO.has(id)) && (id !== 'rival' || this.rival)); }
  list() { if (!this.items(this.tab).length) this.tab = this.tabs[0].k; return this.items(this.tab); }
  label([id, n]) { const p = this.race.player; return id === 'box' ? (p.pitRequest ? 'Cancel the stop' : 'Box this lap') : id === 'nose' ? (p.fixWing === false ? 'New nose: no' : 'New nose if damaged: yes') : n; }
  draw() {
    const L = this.list(), p = this.race.player; this.at = (this.at + L.length) % L.length; const next = p.nextCompound || p.compound; this.sig = p.pitRequest + next;
    this.el.innerHTML = `<header>${this.tabs.map(({ n, k }, i) => `<span data-t="${i}" class="${k === this.tab ? 'on' : ''}">${n}</span>`).join('')}<span data-x="1" class="x" aria-label="Close">&times;</span></header>` + L.map((it, i) => { const c = it[0].startsWith('t:') && TYRES.find((q) => q[0] === it[0].slice(2)); return `<div data-i="${i}" class="${i === this.at ? 'on' : ''}">${c ? `<i style="border-color:${c[2]}"></i>` : ''}<span>${this.label(it)}</span>${c && c[0] === next ? '<em>Next</em>' : ''}</div>`; }).join('');
    this.el.className = 'show'; document.body.classList.add('talk');
  }
  pick() { const it = this.list()[this.at]; if (!it) return; this.onPick(it[0]); if (it[0] === 'nose') { this.t = 7; this.draw(); } else if (it[0].startsWith('t:')) { this.at = this.list().findIndex((q) => q[0] === 'box'); this.t = 7; this.draw(); } else this.close(); }
  // returns true when the menu used the button
  key(e) {
    if (!this.open) return false; this.t = 7;
    if (e === 'up' || e === 'down') { this.at += e === 'up' ? -1 : 1; this.draw(); return true; }
    if (e === 'left' || e === 'right' || e === 'radio') { const T = this.tabs, i = T.findIndex((q) => q.k === this.tab); this.tab = T[(i + (e === 'left' ? -1 : 1) + T.length) % T.length].k; this.at = 0; this.draw(); return true; }
    if (e === 'accept') { this.pick(); return true; }
    if (e === 'back') { this.close(); return true; }
    if (/^n\d$/.test(e)) { const i = +e[1] - 1; if (i < this.list().length) { this.at = i; this.pick(); } return true; }
    return false;
  }
  update(dt) { if (!this.open) return; if ((this.t -= dt) <= 0) { this.close(); return; } const p = this.race.player; if (this.sig !== p.pitRequest + (p.nextCompound || p.compound)) this.draw(); }
}
