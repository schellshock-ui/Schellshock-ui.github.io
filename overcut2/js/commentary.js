// The commentator: calls the big moments, fills quiet stretches, and never talks over your engineer.
import { gapTo } from './answers.js';
import { fmtTime } from './hud.js';
const L = (n) => n.split(' ').pop();
const LINES = {
  go: ['And it is lights out and away they go!', 'The lights go out, and we are racing!', 'Five red lights, and there they go!'],
  lead: ['{a} takes the lead!', 'We have a new leader, and it is {a}!', '{a} goes through! That is for the lead of the race!'],
  you: ['Oh, what a move! {b} never saw that coming.', 'Through goes our driver, up to P{p}!', 'Late on the brakes, and it sticks! P{p} now.', 'That is brave, that is so brave. P{p}!'],
  youlost: ['{b} is through, and that will sting.', 'A place lost there to {b}.'],
  crash: ['{a} is in the wall! That is a huge hit!', 'Oh no, {a} is out of this race!', 'Big trouble for {a}, bits of car everywhere!'],
  sc: ['The safety car is out, and that changes everything.', 'Safety car! All those gaps are gone.'], green: ['Green flag! Off they go again!', 'And we are back to racing!'],
  red: ['Red flag! The race has been stopped.', 'They have seen enough, that is a red flag.'], rain: ['Here comes the rain, and somebody is going to get this wrong.', 'Rain is falling. Who blinks first?'], shower: ['It is raining on one side of the circuit and dry on the other. Incredible.'], dry: ['The rain is easing. Slicks could be the winning call.'],
  fast: ['Fastest lap of the race for {a}, a {t}.', '{a} goes purple! {t}.'], box: ['Here comes our driver into the pits.', 'Into the pit lane, and the crew is ready.'], stop: ['A {t} second stop. Lovely work.', '{t} seconds, and gone!'], slowstop: ['{t} seconds. That is slow, that will hurt.'],
  punct: ['{a} has a puncture! That is cruel.'], last: ['This is the last lap!', 'One lap to go, and look how close this is!'],
  win: ['Unbelievable! Our driver wins the race!', 'Across the line, and that is victory! What a drive!'], podium: ['P{p}! That is a podium, and a very good one.'], points: ['P{p} at the flag. Solid points.'], done: ['P{p} at the finish. They will want more than that.'],
  battle: ['{a} and {b}, nose to tail. This is brilliant.', 'Look at this! {b} is all over the back of {a}.', 'Just {g} seconds between {a} and {b}.'], mine: ['Our driver is hunting down {a}, {g} seconds in it.', '{a} can see that car growing in the mirrors.'], under: ['Huge pressure from {b} behind.', '{b} is right there, looking left, looking right.'],
  calm: ['{a} leads by {g} seconds, and is making this look easy.', 'Settling into a rhythm now, looking after the tyres.', 'Remember, tyre life could decide this one.', 'You can see the racing line getting darker, all that rubber going down.'],
};
export class Commentator {
  constructor(say, busy) { this.say = say; this.busy = busy; this.reset(); }
  reset() { this.wait = 2; this.q = null; this.last = {}; this.lead = null; this.pos = 0; this.fast = 0; this.lapd = false; }
  line(k, x = {}, pr = 1) { const a = LINES[k], i = this.last[k] = ((this.last[k] === undefined ? Math.floor(Math.random() * a.length) : this.last[k] + 1) % a.length); const t = a[i].replace(/\{(\w)\}/g, (_, c) => x[c]); if (!this.q || pr >= this.q.pr) this.q = { t, pr, age: 0 }; }
  event(ev, race, stop) {
    const p = race.player; if (race.solo) return;
    if (ev === 'go') this.line('go', {}, 9); else if (ev.startsWith('dnf:') && ev !== 'dnf:YOU') this.line('crash', { a: L(ev.slice(4)) }, 7); else if (ev === 'out') this.line('crash', { a: 'our driver' }, 9);
    else if (['sc', 'green', 'red', 'rain', 'dry'].includes(ev)) this.line(ev, {}, 6); else if (ev.startsWith('shower:')) this.line('shower', {}, 5); else if (ev.startsWith('punct:')) this.line('punct', { a: ev === 'punct:YOU' ? 'Our driver' : L(ev.slice(6)) }, 4);
    else if (ev === 'box') this.line('box', {}, 3); else if (ev === 'pitdone') this.line(stop > 3.4 ? 'slowstop' : 'stop', { t: stop.toFixed(1) }, 5);
    else if (ev === 'finish') { const n = p.pos; this.q = null; this.line(n === 1 ? 'win' : n <= 3 ? 'podium' : n <= 10 ? 'points' : 'done', { p: n }, 9); this.wait = 1.2; }
  }
  update(dt, race) {
    if (race.solo || race.state === 'grid' || race.state === 'form') return; const p = race.player, o = race.order; this.wait -= dt;
    if (race.state === 'race' && race.raceTime - race.startT > 8 && !race.sc && !race.red) {
      const l = o[0]; if (this.lead && l !== this.lead && !this.lead.inPit) { if (l === p) this.line('you', { p: 1, b: L(this.lead.name) }, 6); else this.line('lead', { a: L(l.name) }, 5); } this.lead = l;
      if (this.pos && p.pos !== this.pos && !p.inPit) { const up = p.pos < this.pos, r = o[up ? p.pos : p.pos - 2]; if (r && !r.inPit && !r.retired && Math.abs(r.dist - p.dist) < 40) this.line(up ? 'you' : 'youlost', { p: p.pos, b: L(r.name) }, up ? 5 : 3); } this.pos = p.pos;
      if (race.fastest && race.fastest.t !== this.fast) { if (this.fast && l.lap > 1) this.line('fast', { a: race.fastest.name === p.name ? 'Our driver' : L(race.fastest.name), t: fmtTime(race.fastest.t) }, 3); this.fast = race.fastest.t; }
      if (!this.lapd && l.lap >= race.laps - 1 && race.laps > 1) { this.lapd = true; this.line('last', {}, 6); }
      if (!this.q && this.wait < -5) { const i = o.indexOf(p), a = o[i - 1], b = o[i + 1], g = (x) => gapTo(race, x); if (a && g(a) < 1.3) this.line('mine', { a: L(a.name), g: g(a).toFixed(1) }); else if (b && g(b) < 0.9) this.line('under', { b: L(b.name) }); else { let best = null; for (let k = 1; k < Math.min(8, o.length); k++) { const d = o[k - 1].dist - o[k].dist; if (o[k] !== p && o[k - 1] !== p && !o[k].inPit && d < 45 && (!best || d < best.d)) best = { d, a: o[k - 1], b: o[k] }; } if (best && Math.random() < 0.7) this.line('battle', { a: L(best.a.name), b: L(best.b.name), g: Math.max(0.1, best.d / 62).toFixed(1) }); else if (o[1]) this.line('calm', { a: l === p ? 'Our driver' : L(l.name), g: Math.max(0.1, (l.dist - o[1].dist) / 62).toFixed(1) }); } }
    }
    if (this.q) { this.q.age += dt; if (this.q.age > 6) this.q = null; else if (!this.busy() && (this.wait <= 0 || this.q.pr >= 6 && this.wait < 6)) { this.say(this.q.t); this.wait = 6 + this.q.t.length * 0.05; this.q = null; } }
  }
}
