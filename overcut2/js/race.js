// Race control: grid, start lights, timing, positions, contact between cars, pit stops.
import { NUMBERS, PLAYER_NUMBER, DRIVERS, TEAMS, UPGRADES, isSlick } from './config.js';
import { PIT } from './track.js';
import { newCar, stepCar, tyreGrip } from './physics.js';
import { makeDriver, aiControl, steerAssist, boxX } from './ai.js';
import { clamp } from './shared.js';
import { HW } from './track.js';
import { applyImpact, stepWreck, repair, noteImpact, upsideDown, SMOKE, FLOOR, SPLIT, summary } from './damage.js';

const COLL_Z = [-1.75, 0, 1.75], COLL_R = 0.98;

// garage setup, each value 0..10 with 5 as the balanced car
export function applySetup(c, s) {
  const w = s.wing - 5, k = s.susp - 5, b = s.bias - 5;
  c.setWing = 1 + w * 0.016; c.aeroMul *= c.setWing; c.dragMul = 1 + w * 0.022;             // more wing: more grip in fast corners, less top speed
  c.grip *= 1 + k * 0.0022; c.kerbK = 1 - k * 0.018;                                       // stiff: sharper on smooth road, nervous over kerbs
  c.biasAdd = b * 0.006;                                                                    // forward: stable stops, more front locking
}

export class Race {
  constructor(track) {
    this.track = track;
    this.all = []; this.drivers = []; this.inputs = [];
    for (let i = 0; i < 20; i++) { this.all.push(newCar(i)); this.inputs.push({ steer: 0, throttle: 0, brake: 0, boost: false, reverse: 0 }); }
    this.cars = this.all.slice(); this.order = this.cars.slice();
    this.player = this.cars[0];
    this.events = [];
  }

  // playerIndex: which entry of DRIVERS the player replaces. gridPos: 1..20.
  setup({ laps = 5, gridPos = 10, playerTeam = 0, difficulty, compound = 'medium', count = 20, weather = 'Dry', upgrades = null, rivalBoost = 0, steerK = 1, assist, brakeHelp, roster = null, rivals = {}, damage = 2, safety = true, solo = false, gridOrder = null, setup = null, slide = 0, sim = 1, stewards = true, drsAuto = true, formation = false, adapt = false, red = true }) {
    this.adapt = adapt && !solo; this.redOk = red && safety && !solo; this.red = null; this.redUsed = false; this.startT = 0; this.formed = false; this.chart = {};
    this.stewards = stewards && !solo; this.drsAuto = drsAuto; this.pens = []; this.detT = [];
    this.damageMode = damage; this.safety = safety && !solo; this.solo = solo; this.sc = null; this.scUsed = 0; this.bestSec = [0, 0, 0]; this.fastest = null; this.track.yellow = null;
    if (solo) count = 1;
    this.rivals = rivals; this.playerHits = {};
    this.brakeHelp = brakeHelp === undefined ? difficulty.brakeAssist * 2 : brakeHelp;
    this.slide = slide; this.assist = assist === undefined ? difficulty.steerAssist : assist;
    this.laps = laps; this.diff = difficulty; this.count = count; this.weather = weather;
    // weather: rain 0..1 falls from the sky, track.wet 0..1 is water lying on the road
    this.storm = weather === 'Storm'; this.fog = weather === 'Fog' ? 1 : 0; const soaked = weather === 'Rain' || this.storm;
    this.track.dry = 0; this.track.rubber = soaked ? 0.05 : 0.3; this.track.shower = { x: 0, w: 1, a: 0, goal: 0 }; this.nextShower = weather === 'Changeable' ? 12 + Math.random() * 30 : 1e9;
    this.micro = weather === 'Changeable' && this.track.theme.micro; if (this.micro) { Object.assign(this.track.shower, { x: this.micro.at * this.track.length, w: this.micro.w * this.track.length, a: 0.5, goal: 0.75 }); this.nextShower = 1e9; }
    this.rain = this.storm ? 1 : soaked ? 0.9 : 0; this.track.wet = soaked ? this.storm ? 0.95 : 0.85 : 0; this.rainGoal = this.rain;
    this.nextWeather = weather === 'Changeable' ? 25 + Math.random() * 45 : 1e9;
    this.haz = this.track.haz = []; this.state = 'grid'; this.t = 0; this.raceTime = 0; this.lights = 0; this.lightsOut = 5 + 0.7 + Math.random() * 1.6;
    this.finishOrder = []; this.events.length = 0; this.leaderFinished = false;
    // AI entries: every driver except the first seat of the player's team, quickest at the front
    const entries = roster ? roster.map((d, k) => ({ name: d.name, team: d.team, pace: d.pace * TEAMS[d.team].pace * (1 + (rivals[d.name] ? rivals[d.name].heat * 0.00012 : 0)), k, no: d.no }))
      : DRIVERS.map((d, k) => ({ name: d[0], team: d[1], pace: d[2] * TEAMS[d[1]].pace, k, no: NUMBERS[k] }));
    const me = roster ? { k: 19 } : entries.splice(entries.findIndex((e) => e.team === playerTeam), 1)[0];
    entries.sort((a, b) => b.pace - a.pace + (Math.random() - 0.5) * 0.006);
    entries.length = count - 1;
    gridPos = clamp(gridPos, 1, count);
    entries.splice(gridPos - 1, 0, { name: 'YOU', team: playerTeam, pace: 1, player: true, k: me.k });
    if (gridOrder) entries.sort((a, b) => gridOrder.indexOf(a.name) - gridOrder.indexOf(b.name));
    this.entries = entries; this.cars = this.all.slice(0, count); this.pDrv = makeDriver(0.94, 3);
    for (let g = 0; g < count; g++) {
      const e = entries[g], c = this.cars[e.player ? 0 : (g < entries.findIndex((x) => x.player) ? g + 1 : g)];
      e.car = c;
      const slot = this.track.grid[g];
      Object.assign(c, newCar(c.id));
      c.x = slot.x; c.z = slot.z; c.psi = Math.PI / 2; c.y = 0;
      c.lap = -1; c.half = true; c.name = e.name; c.team = e.team; c.isPlayer = !!e.player; c.grid = g + 1; c.number = e.player ? PLAYER_NUMBER : e.no;
      c.compound = e.player ? compound : this.track.wet > 0.4 ? 'inter' : ['soft', 'medium', 'medium', 'hard'][(e.k * 7 + g) % 4];
      this.track.locate(c.x, c.z, -1, c._l = {}); c.idx = c._l.i; c.d = c._l.d;
      c.dist = -this.track.length + c.idx * this.track.ds;
      if (e.player) { c.tc = difficulty.tc; c.abs = difficulty.abs; c.grip = difficulty.grip; c.steerHelp = Math.max(difficulty.steerHelp, slide); c.tc = Math.max(c.tc, slide); c.abs = Math.max(c.abs, slide); c.steerK = steerK; this.player = c;
        if (setup) applySetup(c, setup);
        if (upgrades) for (const k in UPGRADES) UPGRADES[k].apply(c, upgrades[k] || 0); if (setup && upgrades) c.aeroMul *= c.setWing; }
      else { c.tc = 1; c.abs = 1; c.grip = 1.0; }
      this.drivers[c.id] = e.player ? null : makeDriver(clamp((1 - (1 - e.pace) * (1 - 0.35 * (difficulty.sharp || 0))) * difficulty.ai * (1 + rivalBoost), 0.8, 1.15), e.k + 1); if (!e.player) { const d = this.drivers[c.id], q = d.sharp = difficulty.sharp || 0; d.calm += q * 0.8; d.launch = Math.min(1, d.launch + q * 0.18); d.guts = Math.min(1.1, d.guts + q * 0.15); }
      if (!e.player && rivals[e.name]) this.drivers[c.id].fight = rivals[e.name].fight;
      // one planned stop in races long enough to need it
      if (!e.player && laps >= 5) this.drivers[c.id].pitLap = clamp(Math.round(laps * (0.32 + ((e.k * 29) % 10) / 26)), 1, laps - 2);
      c.pos = g + 1; c.burn = 0.0019; c.fuel = solo ? 8 : Math.min(105, (laps + 0.6) * this.track.length * c.burn * 0.86);
      if (e.player) { c.simK = sim * (difficulty.steerHelp >= 1 ? 0.6 : 1); if (sim) c.tt = solo ? [92, 92, 90, 90] : [78, 78, 78, 78]; }
      else if (!solo && laps >= 4 && Math.random() < 0.028) c.failAt = 1 + Math.random() * (laps - 2);            // engines still let go now and then
    }
    this.order = this.entries.map((e) => e.car);
    if (formation && !solo) {                  // the last part of a formation lap: warm the tyres, hold position, then line up
      this.state = 'form'; const tr = this.track, i0 = Math.round(tr.n * 0.7);
      this.order.forEach((c, k) => { const i = tr.W(i0 - Math.round(k * 13 / tr.ds)); c.x = tr.lx[i]; c.z = tr.lz[i]; c.psi = Math.atan2(tr.tx[i], tr.tz[i]); c.u = 30; c.gear = 3; tr.locate(c.x, c.z, -1, c._l); c.idx = c._l.i; c.d = c._l.d; c.lap = -1; c.half = true; c.dist = -tr.length + c.idx * tr.ds; });
    }
    if (solo) {                                // flying start for qualifying and time trials
      const c = this.player; c.x = -300; c.z = 0; c.u = 62; c.gear = 5; this.track.locate(c.x, c.z, -1, c._l); c.idx = c._l.i; c.d = c._l.d; this.state = 'race';
    }
  }

  running() { return this.order.filter((c) => !c.retired && !c.finished); }

  step(dt, playerInp) {
    const { cars, track } = this;
    this.t += dt;
    if (this.state === 'grid') {
      this.lights = this.t < 1 ? 0 : Math.min(5, Math.floor(this.t));
      if (this.t >= this.lightsOut) { this.state = 'race'; this.lights = 0; this.startT = this.raceTime; this.events.push('go'); }
    } else if (this.state === 'form') this._form(dt); else this.raceTime += dt;
    const racing = this.state !== 'grid';
    if (racing) { this._weather(dt); this._safety(dt); this._red(dt); if (this.adapt) this._adapt(dt); }

    for (let k = 0; k < cars.length; k++) {
      const c = cars[k], inp = this.inputs[k];
      if (c.retired) {                         // wrecks slide to a stop; marshals clear them away
        if (c.removed) continue;
        inp.steer = 0; inp.throttle = 0; inp.brake = c.hop > 0 ? 0 : upsideDown(c) ? 0.25 : 0.55; inp.boost = false; inp.reverse = 0;
        stepCar(c, inp, dt, track); stepWreck(c, dt); if (c.crossed) c.crossed = false; c.imp = 0;
        if (Math.abs(c.u) < 0.6 && Math.abs(c.v) < 0.8) { c.u = c.v = c.r = 0; c.stopT += dt; if (c.stopT > (c.isPlayer ? 1e9 : Math.abs(c.d) < 8 ? (c.brk & 64 ? 7 : 4) : c.brk & 64 ? 24 : 13)) c.removed = true; }
        continue;
      }
      if (c.isPlayer) {
        if (c.finished) { inp.steer = 0; inp.throttle = 0; inp.brake = 0.25; inp.boost = false; inp.reverse = 0; this._auto(c, inp, dt, 0.55); }
        else {
          Object.assign(inp, playerInp);
          if (c.vLimit < 1e8 && c.u > c.vLimit && !c.inPit) { inp.throttle = 0; if (c.u > c.vLimit + 3) inp.brake = Math.max(inp.brake, 0.35); }
          if (c.pitRequest && !c.autoPit && track.onStraight(c.idx) && c.x > -440 && c.x < -300) { c.autoPit = true; c.pitRequest = false; this.pDrv.pit = true; this.pDrv.box = undefined; this.events.push('box'); }
          // drove in yourself? the crew takes over from the pit entry, wherever you are in the lane
          if (c.inPit && !c.autoPit && !c.pitDone && c.x < 215) { c.autoPit = true; c.pitRequest = false; this.pDrv.pit = true; const own = boxX(c.team); this.pDrv.box = c.x < own - 38 ? own : Math.min(250, c.x + 22 + c.u * c.u / 11); this.events.push('box'); }
          if (c.autoPit) {                         // the car drives itself through the pit stop
            aiControl(c, this.pDrv, track, cars, dt, inp, this.raceTime);
            if (!this.pDrv.pit) c.autoPit = false;
          } else if (this.assist && c.u > 8 && !c.inPit && c.surface < 4) {
            const own = Math.abs(inp.steer), a = steerAssist(c, track, own);
            const h = this.assist;
            inp.steer = clamp(inp.steer * (1 - 0.35 * h) + a * h * (1 - 0.3 * Math.min(1, own)), -1, 1);
          }
          if (this.slide && !c.autoPit && !c.inPit) this._catch(c, inp);
          if (this.brakeHelp && !c.autoPit) {            // 2: the car brakes for corners by itself, 1: only a late, softer nudge if you have left it too long
            const sp = Math.max(c.u, 0), la = Math.round((sp * 0.3 + 4) / track.ds);
            const gr = tyreGrip(c.compound, Math.max(track.wetAt(c.idx, c.d), track.wetAt(track.W(c.idx + la)))), full = this.brakeHelp > 1, tired = (1 - 0.1 * c.damage) * (1 - (c.wear < 0.7 ? 0 : (c.wear - 0.7) * 0.38));
            let vT = 1e9; for (let q = 0; q <= la + (gr < 0.95 ? la * 0.6 : 0); q += 2) { const v = track.vt[track.W(c.idx + q)], w = v > 90 ? v : v * Math.pow(gr, 0.5 + 0.45 * clamp((v - 40) / 35, 0, 1)) * Math.sqrt(tired); vT = Math.min(vT, q > la ? Math.sqrt(w * w + 2 * 11 * gr * (q - la) * track.ds) : w); }      // rain hurts fast corners most, because downforce needs grip to work
            vT *= full ? 0.93 : 1.02;
            if (sp > vT + (full ? 0.5 : 2) && c.surface < 2) { const o = sp - vT; this.helped = (this.helped || 0) + dt; inp.brake = Math.max(inp.brake, full ? clamp(o * 0.4, 0, 1) : clamp((o - 2) * 0.16, 0, 0.7)); inp.throttle = full ? 0 : Math.min(inp.throttle, clamp(1 - (o - 2) * 0.4, 0, 1)); }
          }
        }
      } else {
        const drv = this.drivers[k];
        drv.noPass = !!this.sc || !!this.red || this.state === 'form'; drv.weave = this.state === 'form' && c.u > 18;
        if (racing && !drv.pit && !c.finished) this._strategy(c, drv);
        aiControl(c, drv, track, cars, dt, inp, this.raceTime - this.startT);
        if (c.finished) { inp.throttle *= 0.5; if (c.u > 45) { inp.throttle = 0; inp.brake = 0.2; } }
        if (this.state === 'race' && this.raceTime - this.startT < 2.5) inp.throttle *= this.drivers[k].launch + (1 - this.drivers[k].launch) * ((this.raceTime - this.startT) / 2.5);
      }
      if (!racing) { c.throttle = inp.throttle; c.rpm = 4000 + inp.throttle * 6500; continue; }
      if (c.launchT > 0) {                               // green light: you release the car yourself, quicker reactions save time
        c.launchT -= dt; c.u = 0; c.v = 0; c.r = 0; const press = playerInp && playerInp.launch && !c.jumped;
        if (press || c.launchT <= 0) { this.events.push('launch:' + (press ? (0.6 - c.launchT).toFixed(2) : c.jumped ? 'early' : 'slow')); c.launchT = 0; c.jumped = false; }
        continue;
      }
      if (c.pitTimer > 0) {
        if (c.isPlayer && playerInp && playerInp.launch && c.pitTimer < 1.3) c.jumped = true;
        c.pitTimer -= dt; c.u = 0; c.v = 0; c.r = 0;
        if (c.pitTimer <= 0) { c.wear = 0; c.punct = 0; c.flat = 0; c.tw = [0, 0, 0, 0]; if (c.tt) c.tt = [80, 80, 80, 80]; repair(c, c.fixWing !== false); c.stops++; c.compound = c.nextCompound || c.compound; c.pitDone = true; if (c.isPlayer) { this.events.push('pitdone'); c.launchT = c.jumped ? 0.9 : 0.6; } }
        continue;
      }
      stepCar(c, inp, dt, track);
      if (c.inPit && !c.pitDone && Math.abs(c.u) < 0.8 && c.d > 14.6 && Math.abs(track.px[c.idx]) < PIT.wallX1 - 10 && inp.brake > 0.2) {
        c.pitTimer = 2.2 + Math.random() * 0.6 + c.pitAdd + (Math.random() < 0.07 ? 1.8 : 0) + this.fixTime(c); c.pitLen = c.pitTimer; c.jumped = false; if (c.isPlayer) this.events.push('pit');
      }
      if (!c.inPit) c.pitDone = false;
      if (!c.isPlayer) {
        c.stuck = Math.abs(c.u) < 3 && this.raceTime > 4 ? (c.stuck || 0) + dt : 0;
        if (c.inPit && c.stuck > 5 && this.drivers[k].pit && Math.abs(c.x) < 372) {        // tangled in the pit lane: the crew pushes the car straight again
          const d = c.x < -300 ? 6.5 + 5.9 * clamp((c.x + 380) / 70, 0, 1) : 12.4, i = c.idx; if (c.x > 285) c.pitDone = true; c.z = track.pz[i] + track.nz[i] * d; c.psi = Math.PI / 2; c.u = 7; c.v = c.r = c.steer = 0; c.stuck = 0; c.d = d; c.ghostT = 2.5;
        }
        if (c.stuck > (c.inPit ? 14 : 3.5)) {                     // marshals put the car back on the racing line
          const i = c.idx; c.x = track.lx[i]; c.z = track.lz[i]; c.psi = Math.atan2(track.tx[i], track.tz[i]); c.u = 4; c.v = 0; c.r = 0; c.stuck = 0; c.inPit = false; c.ghostT = 3.5;
        }
      }
      this._drs(c, inp); if (c.isPlayer) this._limits(c, dt);
      if (c.ghostT > 0) c.ghostT -= dt; if (c.wear > 0.94 && !c.inPit && Math.random() < dt * 0.02) this.puncture(c);
      stepWreck(c, dt); this._engine(c); if (c.retired) continue;
      if (!c.finished) {
        const r = applyImpact(c, this.damageMode === 0 ? 0 : c.isPlayer ? this.damageMode : 2, c.isPlayer ? 27 : 24, c.isPlayer || c._byYou > this.raceTime ? 2.5 : 5);
        if (r === 'dnf') this._incident(c); else if (r === 'part' && c.isPlayer) this.events.push('part'); if (r && c.isPlayer) this.events.push('crash');
      } else c.imp = 0;
      this._sectors(c);
      if (c.crossed) {
        c.crossed = false;
        const skip = c.skipLap; c.skipLap = false; if (c.lap >= 1) (this.chart[c.name] = this.chart[c.name] || [])[c.lap] = c.pos;
        if (c.lap >= 1 && !skip) { c.lastLap = this.raceTime - c.lapStart; if ((!c.bestLap || c.lastLap < c.bestLap) && !(this.solo && c.lapBad)) c.bestLap = c.lastLap; if (c.isPlayer) this.events.push('lap'); }
        if (c.lap >= 1 && !skip && c.lastLap && (!this.fastest || c.lastLap < this.fastest.t)) this.fastest = { t: c.lastLap, name: c.name };
        c.lastBad = c.lapBad; c.lapBad = false; c.lapStart = this.raceTime; c.secT = this.raceTime; c.secN = 0;
        if (!c.finished && (c.lap >= this.laps || (this.leaderFinished && c.lap >= 1))) {
          c.finished = true; c.total = this.raceTime + c.pen; this.leaderFinished = true; this.finishOrder.push(c);
          if (c.isPlayer) { this.state = "finish"; this.events.push('finish'); }
        }
      }
    }
    for (const c of cars) { const nb = c.brk & ~(c._hb || 0); c._hb = c.brk; if (nb) this._shed(c, nb); } if (racing && this.haz.length) this._debris(dt);
    if (racing) this._contacts();
    this._positions();
  }

  // slide control: eases the gas when the rear steps out, and scrubs a little speed when the front washes wide
  _catch(c, inp) {
    if (c.u < 9 || c.hop > 0.04) return; const k = this.slide, r = Math.abs(c.ar || 0), f = Math.abs(c.af || 0), t = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
    const rear = t(0.085, 0.2, r); if (rear) { inp.throttle *= 1 - 0.85 * k * rear; if (inp.brake) inp.brake *= 1 - 0.45 * k * rear; const want = Math.atan2(c.v, Math.max(c.u, 6)) * 2.2; inp.steer = clamp(inp.steer + (clamp(want, -1, 1) - inp.steer) * 0.6 * k * rear, -1, 1); }
    const front = t(0.125, 0.21, f) * (1 - rear); if (front) { inp.throttle *= 1 - 0.75 * k * front; if (c.surface < 2) inp.brake = Math.max(inp.brake, 0.34 * k * front); }
    if (c.surface === 2 || c.surface === 3) { inp.throttle = Math.min(inp.throttle, 1 - 0.45 * k); if (inp.brake > 0.5 && c.u > 20) inp.brake = 0.5 + (inp.brake - 0.5) * (1 - 0.6 * k); }
  }

  // DRS rules: within a second of the car ahead at the detection point, dry track, green flag, from lap 2
  _drs(c, inp) {
    const tr = this.track, open = tr.wet < 0.18 && !this.sc && !tr.yellow && !c.inPit && !(c.brk & 2);
    for (let k = 0; k < tr.drs.length; k++) {
      const z = tr.drs[k], past = (c.idx - z.det + tr.n) % tr.n; if (past > 6 || c.drsArm === k) continue;
      c.drsArm = k; const last = this.detT[k], gap = last ? this.raceTime - last.t : 99; this.detT[k] = { t: this.raceTime, c };
      const ok = open && (this.solo || (c.lap >= 1 && last && last.c !== c && gap < 1.0)); c.drsOk = ok ? k : -1; if (ok && c.isPlayer) this.events.push('drs');
    }
    const z = tr.inZone(c.idx); if (c.drsArm >= 0 && (c.idx - tr.drs[c.drsArm].det + tr.n) % tr.n > 12 && z < 0) { if (c.drsWas) { c.drsOk = -1; c.drsWas = false; } c.drsArm = (c.idx - tr.drs[c.drsArm].from + tr.n) % tr.n < tr.n / 2 && !c.drsWas ? -1 : c.drsArm; } if (z >= 0) c.drsWas = true;
    if (!open || c.finished) { c.drsOk = c.finished || !open ? -1 : c.drsOk; c.drsOn = false; return; }
    c.drsReady = z >= 0 && z === c.drsOk;
    if (c.isPlayer) { if (!c.drsReady || inp.brake > 0.08) c.drsOn = false; else if (this.drsAuto && !c.autoPit) c.drsOn = inp.throttle > 0.6 && Math.abs(c.steer) < 0.06; else if (inp.drs) { c.drsOn = !c.drsOn; inp.drs = false; } }
    else if (!c.drsReady) c.drsOn = false;
  }

  // track limits and ignored blue flags. Three warnings, then five seconds each time.
  _limits(c, dt) {
    if (this.raceTime < 8 || c.finished || c.inPit || c.autoPit) { c.offT = 0; return; }
    const out = Math.abs(c.d) > 8.35 && c.ghostT <= 0 && this.raceTime > (c._hitUntil || 0) && c.u > 15;
    if (out && c.offT <= 0) { c.offT = 1.2; c.lapBad = true;
      if (this.stewards) { c.warn++; if (c.warn > 3) this.penalise(c, 5, 'track limits'); else this.events.push('limits:' + c.warn); } else if (this.solo) this.events.push('deleted'); }
    if (!out && Math.abs(c.d) < 7.6) c.offT = Math.max(0, c.offT - dt);
    if (!this.stewards) return;
    let blue = false; for (const o of this.cars) { if (o === c || o.lap <= c.lap || o.retired || o.inPit) continue; const L = this.track.length; let rel = o.dist - c.dist; rel = ((rel % L) + L * 1.5) % L - L * 0.5; if (rel < 0 && rel > -30) blue = true; }
    c.blue = blue; c.blueT = blue ? c.blueT + dt : Math.max(0, c.blueT - dt * 0.5); if (c.blueT > 14) { c.blueT = 0; this.penalise(c, 5, 'ignoring blue flags'); }
  }
  penalise(c, s, why) { if (!this.stewards || c.finished || c.retired) return; c.pen += s; this.pens.push({ name: c.name, s, why }); this.events.push(`pen:${c.name}:${s}:${why}`); }

  // sector times, split at each third of the lap
  _sectors(c) {
    if (c.lap < 0) return;
    const s = Math.floor(c.idx / this.track.n * 3);
    const done = s > c.secN && s === c.secN + 1 ? c.secN : c.crossed && c.secN === 2 ? 2 : -1;
    if (done < 0) return;
    const t = this.raceTime - c.secT; c.secT = this.raceTime; if (done < 2) c.secN = s;
    const pb = !c.bestSec[done] || t < c.bestSec[done], sb = !this.bestSec[done] || t < this.bestSec[done];
    c.sec[done] = t; if (pb) c.bestSec[done] = t; if (sb) this.bestSec[done] = t;
    if (c.isPlayer) { c.secCol = c.secCol || ['', '', '']; if (done === 0) c.secCol = ['', '', '']; c.secCol[done] = sb ? 'p' : pb ? 'g' : 'y'; this.events.push('sector'); }
  }

  // seconds a stop takes on top of the tyres: a new nose is the big one
  fixTime(c) { const q = summary(c.parts); return (c.fixWing !== false && q.fw > 0.12 ? 3.4 : 0) + (q.rw > 0.3 ? 2.5 : 0) + (q.floor > 0.3 || q.pod > 0.3 ? 1.2 : 0) + (q.susp > 0.35 ? 1.6 : 0); }
  // engines: a planned failure for a rival, or yours if you cooked it
  _engine(c) {
    if (c.finished || c.retired) return; const p = c.parts; if (c.failAt && c.dist / this.track.length > c.failAt) { c.failAt = 0; p.eng = 1; }
    if (p.eng > 0.6) c.brk |= SMOKE; if (p.eng >= 1 && (c.dead = (c.dead || 0) + 1) > 260) { c.brk |= SMOKE; c.retired = true; c.stopT = 0; if (c.isPlayer) c.blew = true; this.blew = c.name; this._incident(c); }
  }

  // ---- wings and wheels that come off slide away, lie on the road and are cleared by a marshal when it is safe
  _shed(c, nb) {
    const fx = Math.sin(c.psi), fz = Math.cos(c.psi), R = Math.random, put = (kind, lx, lz) => {
      if (this.haz.length > 9) { const k = this.haz.findIndex((h) => h.rest > 0); this.haz.splice(k < 0 ? 0 : k, 1); }
      const s = kind === 'wh' ? 0.8 : 0.5, side = lx ? Math.sign(lx) : R() < 0.5 ? 1 : -1; this.haz.push({ id: this.hazN = (this.hazN || 0) + 1, kind, team: c.team, own: c.id, i: c.idx, d: c.d, x: c.x + fx * lz + fz * lx, z: c.z + fz * lz - fx * lx, y: 0.5 + (c.hop || 0), vy: 1.5 + R() * 3, vx: fx * c.u * s + fz * side * (1.5 + R() * 4), vz: fz * c.u * s - fx * side * (1.5 + R() * 4), yaw: c.psi, w: (R() - 0.5) * 9, roll: 0, rest: 0, by: {}, man: null, t0: this.raceTime });
    };
    if (nb & 1) put('fw', 0, 2.4); if (nb & 128) put('fl', 0.5, 2.4); if (nb & 256) put('fr', -0.5, 2.4); if (nb & 1024) put('fp', (Math.random() < 0.5 ? 1 : -1) * 0.8, -0.4); if (nb & 4096) put('rear', 0, -1.9); if (nb & 2) put('rw', 0, -2.4); if (nb & 4) put('wh', 0.85, 1.8); if (nb & 8) put('wh', -0.85, 1.8); if (!(nb & 4096)) { if (nb & 16) put('wh', 0.85, -1.8); if (nb & 32) put('wh', -0.85, -1.8); }
  }
  _debris(dt) {
    const tr = this.track, L = {};
    for (let k = this.haz.length - 1; k >= 0; k--) {
      const h = this.haz[k];
      if (!h.rest) {                                           // still moving: slide, bounce, stay between the barriers
        h.vy -= 9.81 * dt; h.y = h.y + h.vy * dt; if (h.y < 0) { h.y = 0; h.vy = h.vy < -1.2 ? -h.vy * 0.42 : 0; } const air = h.y > 0.03, v = Math.hypot(h.vx, h.vz), f = Math.max(0, 1 - (air ? 0.1 : h.kind === 'wh' ? 1.7 : 6) * dt / Math.max(v, 0.01)); h.vx *= f; h.vz *= f; h.x += h.vx * dt; h.z += h.vz * dt; h.yaw += h.w * dt * Math.min(1, v / 6); h.roll += v / 0.34 * dt; h.sp = v;
        tr.locate(h.x, h.z, h.i, L); h.i = L.i; h.d = L.d; const st = tr.onStraight(h.i) && Math.abs(tr.px[h.i]) < 268, mx = (st ? 8.7 : tr.wl[h.i]) - 0.6, mn = -(tr.wr[h.i] - 0.6);
        if (h.d > mx && h.d < mx + 9 || h.d < mn) { const o = h.d > mx ? h.d - mx : h.d - mn, nx = tr.nx[h.i], nz = tr.nz[h.i], q = h.vx * nx + h.vz * nz; h.x -= nx * o; h.z -= nz * o; if (q * o > 0) { h.vx -= 1.4 * q * nx; h.vz -= 1.4 * q * nz; } }
        if (v < 0.25 && !air) h.rest = 0.001;
      } else h.rest += dt;
      // run into it and you pay for it
      if (h.y < 0.7 && this.raceTime - h.t0 > 0.5) for (const c of this.cars) {
        if (c.retired || c.finished || c.ghostT > 0 || c.inPit || h.by[c.id] > this.raceTime || Math.abs(c.idx - h.i) > 6) continue; const dx = h.x - c.x, dz = h.z - c.z, fx = Math.sin(c.psi), fz = Math.cos(c.psi), a = dx * fx + dz * fz, b = dx * fz - dz * fx; if (Math.abs(a) > 2.9 || Math.abs(b) > 1.15 || c.u < 6) continue;
        h.by[c.id] = this.raceTime + 3; if (this.damageMode) { if (h.kind === 'wh') noteImpact(c, Math.min(10, 4 + c.u * 0.07), fx, fz); else if (h.kind === 'rear') noteImpact(c, Math.min(16, 6 + c.u * 0.14), fx, fz); else c.parts.floor = Math.min(1, c.parts.floor + 0.06); if (Math.random() < (c.isPlayer ? 0.3 : 0.1)) this.puncture(c); } c.hit = Math.max(c.hit, 4); if (c.isPlayer) this.events.push('debris');
        h.vx = fx * c.u * 0.5 + (Math.random() - 0.5) * 6; h.vz = fz * c.u * 0.5 + (Math.random() - 0.5) * 6; h.vy = 2 + Math.random() * 2; h.w = (Math.random() - 0.5) * 14; h.rest = 0; h.man = null;
      }
      if (!h.rest) continue;
      // a marshal waits for a gap, runs out, picks it up and runs back
      const near = (sec) => this.cars.some((c) => { if (c.removed || c.inPit || c.retired && Math.abs(c.u) < 1) return false; const g = ((h.i - c.idx + tr.n) % tr.n) * tr.ds; return g < c.u * sec + 14 || tr.length - g < 7; });
      const m = h.man; if (!m) { const sd = tr.onStraight(h.i) ? -1 : h.d >= 0 ? 1 : -1, edge = sd * ((sd > 0 ? tr.wl[h.i] : tr.wr[h.i]) + 0.9), far = Math.abs(edge - h.d); if (h.rest > 3 && !near(2 * far / 5.5 + 1.2)) h.man = { d: edge, home: edge, out: true, i: h.i }; else if (h.rest > 75) this.haz.splice(k, 1); }
      else { const goal = m.out ? h.d : m.home, s = Math.sign(goal - m.d); m.d += s * Math.min(Math.abs(goal - m.d), 5.5 * dt); m.dir = s || 1; m.run = (m.run || 0) + dt; if (Math.abs(m.d) < HW + 1.5 && !(tr.yellow && tr.yellow.t > 1.5)) tr.yellow = { idx: h.i, t: 2 }; if (Math.abs(goal - m.d) < 0.3) { if (m.out) { m.out = false; m.has = true; } else this.haz.splice(k, 1); } if (m.has) { h.x = tr.px[m.i] + tr.nx[m.i] * m.d; h.z = tr.pz[m.i] + tr.nz[m.i] * m.d; h.d = m.d; h.held = true; } }
    }
  }

  _incident(c) {
    this.events.push('dnf:' + c.name);
    if (c.isPlayer) { this.state = 'finish'; this.events.push('out'); return; }
    this.track.yellow = { idx: c.idx, t: 16 };
    const lead = this.running()[0]; if (!lead) return;
    // a wreck blocking the road, or one on fire, can stop the race altogether
    if (this.redOk && !this.redUsed && !this.sc && this.raceTime > 15 && this.laps - lead.lap >= 3 && (this.forceRed || Math.random() < (c.brk & 64 ? 0.5 : Math.abs(c.d) < 7 ? 0.3 : 0.12))) { this.redUsed = true; this.red = { t: 0 }; this.events.push('red'); return; }
    if (this.safety && !this.sc && this.scUsed < 1 && this.raceTime > 12 && this.laps - lead.lap >= 3) {
      this.scUsed++; this.sc = { phase: 'out', t: 0, dist: lead.dist + 170, u: 30 }; this.events.push('sc');
    }
  }

  // the safety car bunches everyone up behind it, then peels off and racing resumes at the line
  _safety(dt) {
    const y = this.track.yellow; if (y) { y.t -= dt; if (y.t <= 0) { this.track.yellow = null; if (!this.sc) this.events.push('clear'); } }
    const sc = this.sc; if (!sc) return;
    const run = this.running().filter((c) => !c.inPit); const lead = run[0]; if (!lead) { this._green(); return; }
    sc.t += dt; const gap = sc.dist - lead.dist;
    sc.u = sc.phase === 'in' ? Math.min(72, sc.u + 9 * dt) : clamp(gap > 110 ? 17 : gap < 24 ? 42 : 33, 0, 60); sc.dist += sc.u * dt;
    for (let i = 0; i < run.length; i++) {
      const c = run[i];
      c.vLimit = i === 0 ? (sc.phase === 'in' ? 38 : clamp(33 + (gap - 28) * 0.4, 14, 58)) : clamp(run[i - 1].u + (run[i - 1].dist - c.dist - 11) * 0.5, 12, 64);
    }
    const last = run[run.length - 1];
    if (sc.phase === 'out' && (sc.t > 24 && gap < 60 && lead.dist - last.dist < 420 || sc.t > 55)) { sc.phase = 'in'; sc.lap = lead.lap; this.events.push('scin'); }
    if (sc.phase === 'in' && lead.lap > sc.lap) this._green();
  }
  // ---- red flag: everyone slows right down, then a standing restart in race order with fresh tyres
  _red(dt) {
    if (!this.red) return; this.red.t += dt; for (const c of this.cars) c.vLimit = Math.max(14, 60 - this.red.t * 9);
    if (this.red.t > 8) { this.red = null; this._regrid(); }
  }
  _regrid() {
    const tr = this.track, run = this.running(), top = Math.max(...run.map((c) => c.lap)); this.track.yellow = null; this.sc = null; this.haz.length = 0;
    for (const c of this.cars) if (c.retired) c.removed = true;
    run.forEach((c, k) => { const s = tr.grid[k]; Object.assign(c, { x: s.x, z: s.z, psi: Math.PI / 2, u: 0, v: 0, r: 0, steer: 0, ax: 0, ay: 0, gear: 1, vLimit: 1e9, inPit: false, pitTimer: 0, launchT: 0, pitDone: false, autoPit: false, pitRequest: false, wheelOff: 0, hop: 0, ghostT: 0, offT: 0, drsOn: false, drsOk: -1, drsArm: -1, crossed: false, half: true, wear: 0, punct: 0, secN: 0, battery: 1, stuck: 0 });
      repair(c); if (c.nextCompound && c.isPlayer) c.compound = c.nextCompound; c.lap = Math.max(-1, c.lap - 1); c.skipLap = c.lap >= 0; tr.locate(c.x, c.z, -1, c._l); c.idx = c._l.i; c.d = c._l.d; c.y = 0; c.dist = c.lap * tr.length + c.idx * tr.ds; c._px = undefined;
      const d = this.drivers[c.id]; if (d) { d.pit = false; d.off = 0; d.press = 0; if (d.pitLap >= 0) d.pitLap = -1; } });
    this.pDrv.pit = false; this.state = 'grid'; this.t = 0; this.lights = 0; this.lightsOut = 5 + 0.7 + Math.random() * 1.6; this.events.push('regrid');
  }
  // rolling round to the grid before the start
  _form(dt) {
    const o = this.order, tr = this.track; for (let i = 0; i < o.length; i++) o[i].vLimit = i === 0 ? 39 : clamp(o[i - 1].u + (o[i - 1].dist - o[i].dist - 12) * 0.6, 8, 52);
    if (o[0].idx > tr.n - 90 / tr.ds || o[0].idx < tr.n * 0.5) this.endForm();
  }
  endForm() {
    const tr = this.track; this.entries.forEach((e, k) => { const c = e.car, s = tr.grid[k]; if (c.tt) c.tt = [82, 82, 82, 82]; Object.assign(c, { flat: 0, tw: [0, 0, 0, 0], x: s.x, z: s.z, psi: Math.PI / 2, u: 0, v: 0, r: 0, steer: 0, ax: 0, ay: 0, gear: 1, vLimit: 1e9, lap: -1, half: true, crossed: false, wear: 0, ghostT: 0, battery: 1 }); repair(c); tr.locate(c.x, c.z, -1, c._l); c.idx = c._l.i; c.d = c._l.d; c.y = 0; c.dist = -tr.length + c.idx * tr.ds; c._px = undefined; if (this.drivers[c.id]) this.drivers[c.id].off = 0; });
    this.state = 'grid'; this.t = 0; this.events.length = 0; this.events.push('regrid');
  }
  // optional: rivals ease off ahead of you and push on behind you, so the race stays close
  _adapt(dt) {
    if ((this.adT = (this.adT || 0) - dt) > 0) return; this.adT = 0.5; const p = this.player; if (p.finished || p.retired) return;
    for (const c of this.cars) { const d = this.drivers[c.id]; if (!d || c.retired) continue; const g = (c.dist - p.dist) / 62, t = 1 - clamp(g * 0.0024, -0.018, 0.03); d.adj += (t - d.adj) * 0.08; }
  }
  puncture(c) { if (c.punct > 0 || c.inPit || c.finished || c.retired) return; c.punct = 0.12; c.punctK = Math.random() < 0.5 ? -1 : 1; this.events.push('punct:' + c.name); }
  _green() { this.sc = null; for (const c of this.cars) c.vLimit = 1e9; this.events.push('green'); }

  // how hard it is raining on the player right now
  rainHere() { const p = this.player, s = this.track.shower; return Math.max(this.rain, s && s.goal > 0 ? Math.max(0, this.track.wetAt(p.idx, 99) - this.track.wet) * 1.1 : 0); }
  _weather(dt) {
    const tr = this.track;
    this.nextWeather -= dt;
    if (this.nextWeather <= 0) { this.rainGoal = this.rainGoal > 0 ? 0 : 0.65 + Math.random() * 0.35; this.nextWeather = 130 + Math.random() * 90; this.events.push(this.rainGoal > 0 ? 'rain' : 'dry'); }
    this.rain += clamp(this.rainGoal - this.rain, -dt / 14, dt / 14);
    // the road rubbers in while it is dry, rain washes it clean again, and a drying track dries first where the cars run
    tr.rubber = clamp(tr.rubber + (tr.wet < 0.15 ? dt / 420 : -dt / 45), 0.03, 1); tr.dry = clamp(tr.dry + (this.rain < 0.12 && tr.wet > 0.05 ? dt / 30 : -dt / 9), 0, 1);
    if (this.fog) this.fog = Math.max(0.35, this.fog - dt / 420);
    // a cloudburst over one part of the lap
    const s = tr.shower; if ((this.nextShower -= dt) <= 0) { if (s.goal > 0) { s.goal = 0; this.nextShower = 40 + Math.random() * 60; this.events.push('showerend'); } else { s.x = Math.random() * tr.length; s.w = tr.length * (0.13 + Math.random() * 0.1); s.goal = 0.55 + Math.random() * 0.3; this.nextShower = 45 + Math.random() * 45; this.events.push('shower:' + (1 + Math.floor(s.x / tr.length * 3))); } }
    s.a += clamp(s.goal - s.a, -dt / 40, dt / 12); if (!this.micro) s.x = (s.x + dt * 1.5) % tr.length;
    if (this.rain > tr.wet) tr.wet = Math.min(this.rain, tr.wet + dt / 38); else tr.wet = Math.max(this.rain, tr.wet - dt / 60);
  }

  // when does an AI car pit, and for what
  _strategy(c, drv) {
    if (c.inPit || this.track.onStraight(c.idx)) return;
    const wet = this.track.wet, left = this.laps - c.lap;
    const wrong = isSlick(c.compound) ? wet > 0.42 + (drv.seed % 5) * 0.04 : wet < 0.2 - (drv.seed % 5) * 0.02;
    if (left < 2 && !(c.punct > 0.05 && left > 0)) return;
    // cover a stop: when someone close on track has just pitted, worn tyres make them follow a lap later
    if (left > 2 && c.stops === 0 && c.wear > 0.3 && drv.seen !== c.lap) { drv.seen = c.lap; for (const o of this.cars) if (o !== c && o.stops > 0 && o.inPit && Math.abs(o.dist - c.dist) < 260 && (drv.seed * 7 + c.lap) % 10 < 6) drv.pitLap = c.lap; }
    if (wrong || c.damage > 0.32 || Math.max(c.parts.fwl, c.parts.fwr) > 0.45 || c.punct > 0.05 || (c.stops === 0 && drv.pitLap >= 0 && c.lap >= drv.pitLap) || c.wear > 0.8) {
      drv.pit = true;
      c.nextCompound = wet > 0.42 || this.rainGoal > 0.5 && wet > 0.25 ? (wet > 0.8 && drv.seed % 2 ? 'wet' : 'inter') : left > 5 ? 'hard' : left > 3 ? 'medium' : 'soft';
    }
  }

  // run on quickly until everyone has taken the flag, so the results table is complete
  finishRest(max = 75) { for (let t = 0; t < max && this.finishOrder.length < this.cars.filter((c) => !c.retired).length; t += 1 / 60) { this.step(1 / 60, {}); this.events.length = 0; if (this.player.retired) this.player.imp = 0; } this.events.length = 0; }

  // gentle autopilot for the cool-down lap after the flag
  _auto(c, inp, dt, pace) {
    if (!this._pd) this._pd = makeDriver(pace, 3);
    aiControl(c, this._pd, this.track, this.cars, dt, inp, this.raceTime);
    if (c.u > 50) { inp.throttle = 0; }
  }

  _positions() {
    const o = this.order;
    o.sort((a, b) => (a.retired !== b.retired ? (a.retired ? 1 : -1) : a.finished && b.finished ? a.total - b.total : a.finished ? -1 : b.finished ? 1 : b.dist - a.dist));
    const Lt = this.track.length;
    for (let i = 0; i < o.length; i++) {
      const c = o[i]; c.pos = i + 1;
      // slipstream from the car directly ahead on the road
      let best = 0;
      for (let k = 0; k < o.length; k++) {
        const a = o[k]; if (a === c) continue;
        let rel = a.dist - c.dist; rel = ((rel % Lt) + Lt * 1.5) % Lt - Lt * 0.5;
        if (rel > 2 && rel < 46 && Math.abs(a.d - c.d) < 1.7) best = Math.max(best, 1 - rel / 46);
      }
      c.draft += (best - c.draft) * 0.05;
    }
  }

  _contacts() {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        if (dx * dx + dz * dz > 42 || a.inPit !== b.inPit || a.removed || b.removed || a.ghostT > 0 || b.ghostT > 0 || Math.abs(a.y + a.hop - b.y - b.hop) > 1.2) continue;
        const afx = Math.sin(a.psi), afz = Math.cos(a.psi), bfx = Math.sin(b.psi), bfz = Math.cos(b.psi);
        let deep = 0, nx = 0, nz = 0, ra = 0, rb = 0;
        for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
          const ex = dx + bfx * COLL_Z[q] - afx * COLL_Z[p], ez = dz + bfz * COLL_Z[q] - afz * COLL_Z[p];
          const dist = Math.hypot(ex, ez), pen = COLL_R * 2 - dist;
          if (pen > deep) { deep = pen; nx = ex / (dist || 1); nz = ez / (dist || 1); ra = COLL_Z[p]; rb = COLL_Z[q]; }
        }
        if (deep <= 0) continue;
        a.x -= nx * deep * 0.5; a.z -= nz * deep * 0.5; b.x += nx * deep * 0.5; b.z += nz * deep * 0.5;
        const avx = a.u * afx + a.v * afz, avz = a.u * afz - a.v * afx, bvx = b.u * bfx + b.v * bfz, bvz = b.u * bfz - b.v * bfx;
        const rel = (bvx - avx) * nx + (bvz - avz) * nz;
        if (rel < 0) {
          const imp = -(1.2) * rel * 0.5;
          const a2x = avx - imp * nx, a2z = avz - imp * nz, b2x = bvx + imp * nx, b2z = bvz + imp * nz;
          a.u = a2x * afx + a2z * afz; a.v = a2x * afz - a2z * afx; b.u = b2x * bfx + b2z * bfz; b.v = b2x * bfz - b2z * bfx;
          // small spin from off-centre hits
          const la = -(nx * afz - nz * afx), lb = (nx * bfz - nz * bfx);
          a.r += clamp(la * ra * imp * 0.02, -0.25, 0.25); b.r += clamp(lb * rb * imp * 0.02, -0.25, 0.25);
          const pw = a.isPlayer || b.isPlayer ? 1 : 0.5; if (pw === 1) a._byYou = b._byYou = this.raceTime + 0.2; noteImpact(a, -rel * pw, nx, nz); noteImpact(b, -rel * pw, -nx, -nz);
          if (rel < -2.5 && (a.isPlayer || b.isPlayer) && this.raceTime > 6) { const o = a.isPlayer ? b : a; if (!(o._hitT > this.raceTime)) { o._hitT = this.raceTime + 3; this.playerHits[o.name] = (this.playerHits[o.name] || 0) + 1; this.events.push('hit:' + o.name); } }
          if (rel < -3.5 && this.raceTime - this.startT > 12 && this.damageMode) for (const q of [a, b]) if (Math.random() < 0.022 * Math.min(2, -rel / 5)) this.puncture(q);
          if (a.isPlayer || b.isPlayer) { const d = this.drivers[(a.isPlayer ? b : a).id]; if (d && rel < -2.5) d.fight = Math.min(1, (d.fight || 0.2) + 0.35); }                 // they remember who hit them
          a._hitUntil = b._hitUntil = this.raceTime + 3;
          if (this.stewards && rel < -6.5 && this.raceTime > 9 && !a.retired && !b.retired) {
            const va = avx * nx + avz * nz, vb = -(bvx * nx + bvz * nz), an = afx * nx + afz * nz, bn = -(bfx * nx + bfz * nz);      // closing share and nose-first test
            const guilty = va > 0.7 * -rel + Math.max(0, -vb) * 0 && an > 0.55 && va > vb + 3 ? a : vb > 0.7 * -rel && bn > 0.55 && vb > va + 3 ? b : an > 0.7 && avx * nx + avz * nz > bvx * nx + bvz * nz + 6.5 && bn < 0.2 ? a : bn > 0.7 && an < 0.2 ? b : null;
            if (guilty && !(guilty._penT > this.raceTime)) { guilty._penT = this.raceTime + 12; this.penalise(guilty, -rel > 15 ? 10 : 5, 'causing a collision'); }
          }
          a.touch = (a.touch || 0) + 1; b.touch = (b.touch || 0) + 1;
          a.hit = Math.max(a.hit, -rel); b.hit = Math.max(b.hit, -rel);
        }
      }
    }
  }
}
