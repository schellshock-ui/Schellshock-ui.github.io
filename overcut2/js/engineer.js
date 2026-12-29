// Your race engineer: short, useful radio calls, never more than one every few seconds.
import { isSlick } from './config.js';
import { summary } from './damage.js';
import { TEMP } from './physics.js';
import { answer, advice, gapTo } from './answers.js';
import { fmtTime } from './hud.js';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export class Engineer {
  constructor(say) { this.say = say; this.talk = 1; this.reset(); }
  // you asked, so this jumps the queue
  ask(id, race, ex) { const t = answer(id, race, ex); if (t) { this.say(t, true); this.wait = 5 + t.length * 0.03; } return t; }
  reset() { this.wait = 3; this.q = []; this.done = {}; this.pos = 0; this.lap = 0; this.mid = 0; this.seen = {}; }
  add(text, pr = 1, key = null) { if (pr < [4, 2, 1][this.talk]) return; if (key) { if (this.done[key]) return; this.done[key] = 1; } this.q.push({ text, pr, t: 9 }); this.q.sort((a, b) => b.pr - a.pr); }
  event(ev, race) {
    const p = race.player;
    if (ev === 'sc') this.add('Safety car deployed. Slow down, hold position, no overtaking.', 5);
    else if (ev === 'scin') this.add('Safety car in this lap. Get heat into those tyres.', 5);
    else if (ev === 'green') this.add('Green, green. Racing again.', 5);
    else if (ev === 'part') { const q = summary(p.parts), b = p.brk; this.add(b & 512 ? 'Part of the front wing is dragging under the car. Box and we will change the nose.' : b & (1 | 128 | 256) && q.fw > 0.3 ? 'We have lost some front wing. You will feel understeer. Box when you can.' : b & 1024 ? 'Floor damage. We are losing downforce, so be careful in the fast corners.' : 'We have lost some bodywork. Box when you can and we will fix it.', 4); }
    else if (ev === 'blown') this.add('That is the engine. Pull over and switch it off. Sorry.', 9);
    else if (ev === 'red') this.add('Red flag, red flag. Slow down. We will restart from the grid, and everyone gets new tyres.', 6);
    else if (ev === 'punct:YOU') this.add('We are losing pressure, that is a slow puncture. Box this lap, take it easy.', 6);
    else if (ev.startsWith('punct:') && race.player) { const c = race.cars.find((x) => x.name === ev.slice(6)); if (c && Math.abs(c.pos - p.pos) < 3) this.add(`${c.name.split(' ').pop()} has a puncture. They will be slow.`, 3); }
    else if (ev === 'rain') this.add('Rain on the radar. Intermediates are ready if you want them.', 4);
    else if (ev.startsWith('shower:')) this.add(`Heavy shower in sector ${ev.slice(7)} only. The rest is dry, so be careful in there.`, 4);
    else if (ev === 'showerend') this.add('That shower is moving away. The track will dry up.', 3);
    else if (ev === 'dry') this.add('Rain is easing. The track will come back to slicks.', 3);
    else if (ev === 'pitdone') this.add(pick(['Good stop. Head down now.', 'Tyres are on. Push when they are ready.']), 3);
    else if (ev.startsWith('dnf:') && ev !== 'dnf:YOU' && race.raceTime > 5) this.add(`${ev.slice(4)} is out of the race. Watch for debris.`, 3);
    else if (ev === 'drs' && !race.solo) this.add('You have DRS. Use it.', 3, 'drs' + p.lap);
    else if (ev.startsWith('limits:')) this.add(`Track limits, warning ${ev.slice(7)} of 3.${ev.slice(7) === '3' ? ' Next one is five seconds.' : ''}`, 4);
    else if (ev.startsWith('pen:YOU')) { const [, , s, w] = ev.split(':'); this.add(`${s} second penalty for ${w}. It is added at the finish.`, 5); }
    else if (ev === 'finish') {
      if (race.solo) { if (p.lastLap) this.add(`${fmtTime(p.lastLap)}. ${p.lastLap <= p.bestLap ? 'Nice work.' : 'Good effort.'}`, 5); }
      else { const n = p.pos; this.q = []; this.add(n === 1 ? pick(['Yes! P1! You have won it! What a drive!', 'That is the win! Unbelievable! Get in there!']) : n <= 3 ? pick([`P${n}! That is a podium! Brilliant job!`, `Podium, P${n}! The whole garage is going crazy!`]) : n <= 10 ? `P${n}, that is points. Really good race, well done.` : pick([`P${n}. Tough one, but you never gave up. We go again.`, `P${n} today. Not what we wanted. Chin up, we will come back stronger.`]), 9); this.wait = 0.4; }
    }
    else if (ev === 'out') { this.q = []; this.add(pick(['Are you OK? Switch it off and climb out. We will get them next time.', 'That is our race done. Tell me you are OK. Head up.']), 9); this.wait = 1; }
    else if (ev === 'lap' && race.solo && p.lastLap) { const d = p.lastLap - p.bestLap; this.add(`${fmtTime(p.lastLap)}. ${p.lastBad ? 'It will not count, track limits.' : d <= 0.0005 ? 'That is your best.' : `${d.toFixed(1)} off your best.`}`, 4); }
    else if (ev === 'lap' && !race.solo) {
      const o = race.order, i = o.indexOf(p), a = o[i - 1], b = o[i + 1], left = race.laps - p.lap, gap = (x) => (Math.abs(x.dist - p.dist) / Math.max(30, p.u)).toFixed(1);
      if (left === 1) this.add(a && gap(a) < 2 ? `Last lap. ${a.name} is ${gap(a)} ahead. Go get them.` : 'Last lap. Bring it home.', 4);
      else if (left > 1) this.add(a ? `P${i + 1}. Gap to ${a.name} ahead, ${gap(a)}. ${left} laps to go.` : `You are leading. ${b ? `${b.name} is ${gap(b)} behind.` : ''} ${left} laps to go.`, 2);
    }
  }
  update(dt, race) {
    const p = race.player; const over = p.finished || p.retired; if (race.state !== 'race' && !over) return;
    this.wait -= dt; for (const m of this.q) m.t -= dt; this.q = this.q.filter((m) => m.t > 0);
    if (!race.solo && !over) {
      if (p.wear > 0.55) this.add('Tyres are starting to go. Think about a stop.', 3, 'w1' + p.stops); if (p.wear > 0.78) this.add('Tyres are gone. Box, box.', 4, 'w2' + p.stops);
      const wet = race.track.wet; if (isSlick(p.compound) && wet > 0.45) this.add('It is too wet for slicks. Box for intermediates.', 4, 'x1' + p.stops); if (!isSlick(p.compound) && wet < 0.15 && race.rain < 0.05) this.add('Track is dry. Box for slicks.', 4, 'x2' + p.stops);
      if (p.blue) this.add('Blue flag. Let the leaders through.', 4, 'bl' + p.lap); if (p.battery < 0.12 && p.mode === 2) this.add('Battery is nearly empty. Switch to save.', 3, 'bt' + p.lap);
      if (p.tt) { const hot = Math.max(...p.tt), avg = p.tt.reduce((x, y) => x + y, 0) / 4, o = TEMP[p.compound]; if (hot > o + 34) this.add('Tires are overheating. Give them a few easy corners.', 3, 'th' + p.lap); else if (avg < o - 24 && race.raceTime > 25) this.add('Tires are getting cold. Work some heat into them.', 2, 'tc' + p.lap); }
      if (p.flat > 0.3) this.add('You have flat spotted a tire. That is the vibration you feel.', 3, 'fs' + p.stops); if (p.engT > 121) this.add('Engine is running hot. The radiators are damaged. Lift early and get out of the slipstream.', 4, 'eh' + p.lap);
      const g = p.parts; if (g.gear > 0.35) this.add('Gearbox is hurt. Shifts will be slow, so short shift if you can.', 3, 'gb'); if (g.eng > 0.6) this.add('We are losing the engine. Save it and we might get home.', 5, 'eg');
      if (p.damage > 0.3) this.add('Damage is costing us pace. Box this lap.', 4, 'd' + p.stops);
      if (this.pos && p.pos <= 3 && this.pos > 3) this.add('That is a podium place. Keep it clean.', 3, 'pod'); if (this.pos > 1 && p.pos === 1 && race.raceTime > 15) this.add('P1. You are leading the race.', 4, 'p1'); this.pos = p.pos;
      // other teams' stops around you, and the undercut
      for (const c of race.cars) if (c !== p && c.inPit && c.autoPit !== false && Math.abs(c.pos - p.pos) <= 2 && !this.seen[c.name + c.stops] && gapTo(race, c) < 14) { this.seen[c.name + c.stops] = 1; const w = p.wear > 0.42 && race.laps - p.lap > 1; this.add(`${c.name.split(' ').pop()} ${c.pos < p.pos ? 'ahead' : 'behind'} is pitting.${w ? c.pos < p.pos ? ' Push now, we can jump them.' : ' They are trying the undercut. Box to cover it.' : ''}`, 3); }
      if (this.talk === 2 && (this.mid -= dt) <= 0 && this.q.length === 0) { this.mid = 24; const o = race.order, i = o.indexOf(p), a = o[i - 1], b = o[i + 1]; if (b && gapTo(race, b) < 0.9) this.add(`${b.name.split(' ').pop()} is right behind you.`, 2); else if (a && gapTo(race, a) < 1.2) this.add(`${a.name.split(' ').pop()} is ${gapTo(race, a).toFixed(1)} ahead. Within range.`, 2); else if (p.lap > 0) this.add(pick(['Good rhythm, keep it there.', 'Smooth hands, looking good.', advice(race)[1]]), 1); }
    }
    if (this.wait <= 0 && this.q.length) { const m = this.q.shift(); this.say(m.text); this.wait = Math.max([13, 6.5, 5][this.talk], m.text.length * 0.07); }
  }
}
