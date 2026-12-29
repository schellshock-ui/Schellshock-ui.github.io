// Vehicle dynamics: a two-axle model with load-sensitive tyres, downforce, drag and combined slip.
import { CAR, COMPOUNDS } from './config.js';
import { HW, PIT, heightAt } from './track.js';
import { clamp, smooth } from './shared.js';
import { freshDamage, noteImpact, FW, RW, FWL, FWR } from './damage.js';

const G = 9.81, RHO = 1.2;
const _loc = {};

// grip multiplier of a compound for how wet the track is (0..1)
export function tyreGrip(compound, wet) { const t = COMPOUNDS[compound]; return t.dry + (t.soaked - t.dry) * wet; }

// tyre temperatures: every compound has a window where it works best
export const TEMP = { soft: 94, medium: 99, hard: 105, inter: 72, wet: 62 };
export const tempGrip = (c, comp) => { if (!c.tt) return 1; let s = 0; for (let k = 0; k < 4; k++) { const d = Math.max(0, Math.abs(c.tt[k] - TEMP[comp]) - 9) / 40; s += Math.min(1, d * d); } return 1 - 0.034 * s * c.simK; };
function heatTyres(c, dt, af, ar, load, wet, comp) {
  const sp = Math.abs(c.u), opt = TEMP[c.compound], air = 26 - 8 * wet, side = clamp(c.ay / 45, -1, 1);
  for (let k = 0; k < 4; k++) {
    const front = k < 2, left = k % 2 === 0, slip = Math.abs(front ? af : ar), ld = 1 + (left ? -side : side) * 0.75, work = slip * sp * ld * 6.4 + sp * 0.34 + (front ? c.brake * Math.min(sp, 55) * 0.42 : c.throttle * 14 * (sp < 60 ? 1 : 0.6)) + (c.lockF && front ? 160 : 0) + (c.spinR && !front ? 130 : 0);
    const soft = comp.wear > 1.3 ? 1.12 : comp.wear < 0.7 ? 0.9 : 1, cool = (c.tt[k] - air) * (0.21 + sp * 0.0052 + wet * 0.42); c.tt[k] = clamp(c.tt[k] + (work * soft * (c.surface >= 2 ? 0.5 : 1) - cool) * dt * 0.42, 20, 160);
    c.tw[k] += dt * (0.0002 + 0.004 * slip * Math.min(1, sp / 50) * ld * (1 + Math.max(0, c.tt[k] - opt - 12) * 0.02) + (c.lockF && front || c.spinR && !front ? 0.01 : 0));
  }
}
export function newCar(id) {
  return {
    id, x: 0, z: 0, y: 0, psi: 0, u: 0, v: 0, r: 0,
    steer: 0, throttle: 0, brake: 0, gear: 1, rpm: CAR.idle, autoGears: true,
    ax: 0, ay: 0, idx: 0, d: 0, lap: 0, dist: 0, half: false, surface: 0,
    compound: 'medium', wear: 0, battery: 1, boosting: false, draft: 0,
    lockF: 0, spinR: 0, slip: 0, inPit: false, limiter: false, pitTimer: 0, pitDone: false,
    tc: 1, abs: 1, grip: 1, steerHelp: 0, hit: 0, wallHit: 0,  powerMul: 1, aeroMul: 1, wearMul: 1, pitAdd: 0, steerK: 1, launchT: 0, punct: 0, punctK: 0, skipLap: false, jumped: false, pitLen: 0, wheelOff: 0, dragMul: 1, biasAdd: 0, kerbK: 1, mode: 1, drs: 0, drsOn: false, drsOk: -1, drsArm: -1, pen: 0, warn: 0, offT: 0, blueT: 0, lapBad: false, stops: 0, stuck: 0, ghostT: 0, _byYou: 0, _hitT: 0, _px: undefined, pitRequest: false, autoPit: false, nextCompound: null, finished: false, lastLap: 0, bestLap: 0, lapStart: 0, total: 0,
    fuel: 0, tt: null, tw: [0, 0, 0, 0], simK: 1, flat: 0, af: 0, ar: 0, engT: 100, shiftT: 0, failAt: 0, fixWing: true, _hb: 0,
    ...freshDamage(), pitch: 0, roll: 0, wheelSpin: 0, offTrack: 0, vLimit: 1e9, sec: [0, 0, 0], bestSec: [0, 0, 0], secN: 0, secT: 0,
  };
}

export function maxSteer(speed, mu = 1.7) {
  if (speed < 6) return 0.4;
  return Math.min(0.4, CAR.L * mu * (G / (speed * speed) + 0.0033) + 0.085);
}

const SURF_MU = [1.0, 0.95, 0.64, 0.5, 0.97];
const SURF_ROLL = [0.012, 0.016, 0.075, 0.22, 0.012];

export function stepCar(c, inp, dt, track) {
  const P9 = c.parts, m = CAR.mass + c.fuel, L = CAR.L, a = CAR.a, b = CAR.b;
  const speed = Math.hypot(c.u, c.v);
  // ---- inputs
  const comp = COMPOUNDS[c.compound];
  const wearLoss = c.wear < 0.7 ? c.wear * 0.1 : 0.07 + (c.wear - 0.7) * 0.38;
  const wet = c.localWet = track.wetAt(c.idx, c.d), gv = c.surface === 0 ? track.groove(c.idx, c.d) : 0.5;
  const mu = comp.mu * tyreGrip(c.compound, wet) * (1 - wearLoss) * c.grip * (1 - 0.1 * c.damage) * (c.surface === 1 ? SURF_MU[1] * c.kerbK : SURF_MU[c.surface]) * (c.hop > 0.04 ? 0.08 : 1) * (1 + (track.rubber || 0) * (1 - wet) * (gv > 0.35 ? 0.012 : -0.03)) * (1 - 0.34 * c.punct) * tempGrip(c, c.compound) * (1 - 0.05 * c.flat);
  const dMax = maxSteer(speed, comp.mu);
  const target = clamp(inp.steer, -1, 1) * dMax;
  // the player's wheel takes about a quarter of a second from centre to full lock, so taps are gentle
  const rate = (c.isPlayer && !c.autoPit ? c.steerK * dMax / 0.24 : 2.6) * dt;
  c.steer += clamp(target - c.steer, -rate, rate);
  c.steer = clamp(c.steer, -dMax, dMax);
  c.throttle = clamp(inp.throttle, 0, 1); c.brake = clamp(inp.brake, 0, 1);
  if (c.punct > 0) c.punct = Math.min(1, c.punct + dt * (0.006 + 0.012 * Math.min(1, speed / 60)));
  const delta = c.steer + c.bent * 0.011 + (P9.fwr - P9.fwl) * 0.0022 * Math.min(1, speed / 40) + c.punct * c.punctK * 0.006, cd = Math.cos(delta), sd = Math.sin(delta);

  // ---- gearbox
  const top = CAR.gears[c.gear - 1];
  c.rpm = Math.max(CAR.idle, Math.abs(c.u) / top * CAR.redline);
  if (c.autoGears) {
    if (c.rpm > 11850 && c.gear < 8) { c.gear++; if (P9.gear > 0.25) c.shiftT = 0.1 + 0.35 * P9.gear * Math.random(); }
    else if (c.gear > 1 && Math.abs(c.u) < CAR.gears[c.gear - 2] * 0.86) c.gear--;
  } else {
    if (inp.shiftUp && c.gear < 8) { c.gear++; if (P9.gear > 0.25) c.shiftT = 0.1 + 0.35 * P9.gear * Math.random(); }
    if (inp.shiftDown && c.gear > 1 && Math.abs(c.u) < CAR.gears[c.gear - 2] * 1.02) c.gear--;
  }

  // ---- vertical loads
  const u2 = c.u * c.u;
  const DF = 0.5 * RHO * CAR.ClA * c.aeroMul * (1 - 0.12 * c.damage) * (1 - 0.13 * P9.floor) * u2 * (c.surface >= 2 ? 0.7 : 1);
  const tr = m * c.ax * CAR.cgH / L;
  // DRS: the rear wing flap swings open, shedding drag and rear downforce
  c.drs += clamp((c.drsOn ? 1 : 0) - c.drs, -dt * 7, dt * 5);
  const Fzf = Math.max(200, m * G * b / L + DF * CAR.aeroFront * (c.brk & FW ? 0.62 : 1 - 0.3 * (0.5 * (P9.fwl + P9.fwr)) - (c.brk & (FWL | FWR) ? 0.06 : 0)) - tr);
  const Fzr = Math.max(200, m * G * a / L + DF * (1 - CAR.aeroFront) * (1 - 0.2 * c.drs) * (c.brk & RW ? 0.7 : 1 - 0.18 * P9.rw) + tr);

  // ---- slip angles and lateral forces
  const uu = Math.max(Math.abs(c.u), 3.0);
  const af = Math.atan2(c.v + a * c.r, uu) - delta * Math.min(1, Math.abs(c.u) / 3.0);
  const ar = Math.atan2(c.v - b * c.r, uu);
  const B = CAR.tyreB, C = CAR.tyreC;
  const limF = mu * Fzf * (1 - 0.04 * (Fzf / 6000)) * (1 - 0.1 * Math.max(P9.s0, P9.s1)), limR = mu * 1.09 * Fzr * (1 - 0.04 * (Fzr / 6000)) * (1 - 0.1 * Math.max(P9.s2, P9.s3));
  let Fyf = -limF * Math.sin(C * Math.atan(B * af));
  let Fyr = -limR * Math.sin(C * Math.atan(B * ar));

  // ---- longitudinal forces
  let P = CAR.power * c.powerMul * (1 - 0.16 * P9.eng) * (c.mode === 0 ? 0.965 : c.mode === 2 && c.battery > 0.06 ? 1.04 : 1);      // battery mode: save, balanced, attack
  c.boosting = !!inp.boost && c.battery > 0.02 && c.throttle > 0.5;
  if (c.boosting) { P += CAR.boostPower; c.battery = Math.max(0, c.battery - dt / 22); }
  else c.battery = clamp(c.battery + dt * ((0.008 + 0.05 * c.brake) * (c.mode === 0 ? 2.1 : 1) - (c.mode === 2 && c.throttle > 0.5 && c.battery > 0.05 ? 0.024 : 0)), 0, 1);
  const shape = c.rpm > CAR.redline ? 0 : 0.7 + 0.3 * smooth(4500, 9500, c.rpm);
  let thr = c.throttle; if (c.shiftT > 0) { c.shiftT -= dt; thr = 0; }
  let limiterSpeed = 0;
  if (c.limiter) { limiterSpeed = PIT.limit; if (c.u > limiterSpeed) thr = 0; }
  let Fdrive = thr * P / (0.9 * top) * shape;
  const sgn = c.u >= 0 ? 1 : -1;
  let Fb = c.brake * 1.06 * mu * (Fzf + Fzr);
  if (c.limiter && c.u > limiterSpeed + 0.5) Fb = Math.max(Fb, 0.5 * m * G);
  const bias = clamp(Fzf / (Fzf + Fzr) + 0.07 + (CAR.brakeBias - 0.58) + c.biasAdd, 0.4, 0.8);
  let Fbf = Fb * bias, Fbr = Fb * (1 - bias);
  if (inp.reverse && c.u < 1.5) { Fdrive = -0.35 * m * G * inp.reverse; }
  const engBrake = (1 - thr) * 0.07 * m * G * (speed > 1 ? 1 : 0);

  // traction control / ABS
  c.lockF = 0; c.spinR = 0;
  const availF = Math.sqrt(Math.max(0, 1 - (Fyf / limF) ** 2)) * limF;
  const availR = Math.sqrt(Math.max(0, 1 - (Fyr / limR) ** 2)) * limR;
  if (Fbf > availF * 0.98) { if (c.abs > 0) Fbf = Math.min(Fbf, Math.max(availF * 0.98, limF * 0.55 * (1 - c.abs) + availF * 0.98 * c.abs)); }
  if (Fbf > limF) { c.lockF = 1; Fbf = limF * 0.9; Fyf *= 0.2; }
  let Fxr = Fdrive - (Fbr + engBrake) * sgn;
  const tcLim = Math.max(availR, limR * 0.35) * 0.97;
  if (c.tc > 0 && Fxr > tcLim) Fxr = Fxr + (tcLim - Fxr) * c.tc;
  if (c.abs > 0 && Fxr < -availR * 0.8) Fxr = -Math.max(availR * 0.8, limR * 0.5 * (1 - c.abs));
  if (Math.abs(Fxr) > limR) { c.spinR = 1; const ov = Math.min(1, (Math.abs(Fxr) / limR - 1) / 0.9); Fxr = Math.sign(Fxr) * limR * 0.88; Fyr *= 0.78 - 0.34 * ov; }      // the rear steps out progressively, it never just lets go
  else { const cap = Math.sqrt(Math.max(0.03, 1 - (Fxr / limR) ** 2)) * limR; if (Math.abs(Fyr) > cap) Fyr = Math.sign(Fyr) * cap; }
  const Fxf = -Fbf * sgn;
  if (!c.lockF) { const cap = Math.sqrt(Math.max(0.03, 1 - (Fxf / limF) ** 2)) * limF; if (Math.abs(Fyf) > cap) Fyf = Math.sign(Fyf) * cap; }

  // ---- drag, rolling resistance, slope
  const drag = 0.5 * RHO * CAR.CdA * c.u * Math.abs(c.u) * c.dragMul * (1 + 1.1 * c.punct * c.punct) * (1 - 0.32 * c.draft) * (1 - 0.17 * c.drs);
  const roll = SURF_ROLL[c.surface] * m * G * (speed > 0.3 ? sgn : 0);
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  const h0 = heightAt(c.x, c.z, c.idx);
  const slope = (heightAt(c.x + fx * 2, c.z + fz * 2, c.idx) - h0) / 2;
  const slopeSide = (heightAt(c.x + fz * 1.5, c.z - fx * 1.5, c.idx) - h0) / 1.5;

  // ---- equations of motion (body frame: u forward, v left)
  const k = smooth(2.0, 7.0, speed);          // blend to a kinematic model when nearly stopped
  const axF = (Fxf * cd - Fyf * sd + Fxr - drag - roll) / m - G * slope;
  const ayF = (Fyf * cd + Fxf * sd + Fyr) / m - G * slopeSide * 0.5;
  const rd = (a * (Fyf * cd + Fxf * sd) - b * Fyr) / CAR.Iz;
  let help = 0;
  if (c.steerHelp > 0) {                       // stability help: catch slides before they become spins
    const excess = Math.abs(c.v) - 0.05 * Math.abs(c.u) - 0.7;
    if (excess > 0) help = c.steerHelp * 1.6 * Math.sign(c.v) * Math.min(excess, 6);
  }
  c.u += (axF + c.v * c.r * k) * dt;
  c.v += (ayF - c.u * c.r) * k * dt;
  c.r += (rd + help) * k * dt;
  if (help) c.v *= 1 - Math.min(1, dt * 1.5 * c.steerHelp);
  if (k < 1) {
    const rk = c.u * Math.tan(delta) / L;
    c.r += (rk - c.r) * (1 - k) * Math.min(1, dt * 12);
    c.v *= 1 - (1 - k) * Math.min(1, dt * 10);
    if (speed < 0.6 && thr < 0.02 && !inp.reverse) { c.u *= 1 - Math.min(1, dt * 6); }
  }
  c.ax += (axF - c.ax) * Math.min(1, dt * 12);
  c.ay += (ayF - c.ay) * Math.min(1, dt * 12);

  // ---- integrate position
  c.psi += c.r * dt;
  const f2x = Math.sin(c.psi), f2z = Math.cos(c.psi);
  c.x += (c.u * f2x + c.v * f2z) * dt;
  c.z += (c.u * f2z - c.v * f2x) * dt;

  // ---- track limits, walls, pit lane
  track.locate(c.x, c.z, c.idx, _loc);
  const i = _loc.i; let d = _loc.d;
  const prevIdx = c.idx; c.idx = i;
  let dMaxL = track.wl[i] - 1.05, dMinR = -(track.wr[i] - 1.05);
  const px = track.px[i], st = track.onStraight(i);
  if (st && Math.abs(px) < PIT.x1 + 70) {
    if (!c.inPit && d > PIT.wallD + 0.4 && (px < -PIT.wallX1 || px > PIT.wallX1)) c.inPit = true;
    if (c.inPit && d < PIT.wallD - 0.4 && (px < -PIT.wallX1 || px > PIT.wallX1)) c.inPit = false;
    if (Math.abs(px) <= PIT.wallX1) {
      if (c.inPit) dMinR = PIT.wallD + 1.2; else dMaxL = PIT.wallD - 1.2;
    }
  } else c.inPit = false;
  c.limiter = c.inPit && Math.abs(px) <= PIT.wallX1 + 8;
  if (d > dMaxL || d < dMinR) {
    const over = d > dMaxL ? d - dMaxL : d - dMinR;
    const nx = track.nx[i], nz = track.nz[i];
    c.x -= nx * over; c.z -= nz * over; d -= over;
    let vx = c.u * f2x + c.v * f2z, vz = c.u * f2z - c.v * f2x;
    const vn = vx * nx + vz * nz;
    if (vn * over > 0) {
      c.hit = Math.max(c.hit, Math.abs(vn)); c.wallHit = Math.max(c.wallHit, Math.abs(vn)); noteImpact(c, Math.abs(vn), nx * Math.sign(over), nz * Math.sign(over));
      vx -= 1.25 * vn * nx; vz -= 1.25 * vn * nz;
      const fr = 1 - Math.min(0.5, Math.abs(vn) * 0.03) - 0.02;
      vx *= fr; vz *= fr;
      c.u = vx * f2x + vz * f2z; c.v = vx * f2z - vz * f2x;
      // swing the nose back along the wall
      const tAng = Math.atan2(track.tx[i], track.tz[i]);
      let da = tAng - c.psi; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > Math.PI / 2) da = da > 0 ? da - Math.PI : da + Math.PI;
      c.psi += da * 0.12; c.r *= 0.6;
    }
  }
  c.d = d;
  c.surface = track.surface(i, d);
  c.offTrack = c.surface >= 2 ? c.offTrack + dt : 0;
  c.y = heightAt(c.x, c.z, i);

  // ---- lap counting
  const n = track.n;
  if (i > n * 0.4 && i < n * 0.6) c.half = true;
  if (prevIdx > n * 0.9 && i < n * 0.1) { if (c.half) { c.lap++; c.half = false; c.crossed = true; } }
  else if (prevIdx < n * 0.1 && i > n * 0.9) { if (!c.half) { c.lap--; c.half = true; c.skipLap = true; } }      // rolled back over the line: that lap counts again when you cross it properly
  c.dist = c.lap * track.length + i * track.ds + _loc.along;

  // ---- tyres and feedback values
  c.af = af; c.ar = ar; const slipSum = Math.abs(af) + Math.abs(ar);
  c.slip = k * slipSum;
  c.wear = Math.min(1, c.wear + dt * comp.wear * c.wearMul * (comp.dryWear ? comp.dryWear + (1 - comp.dryWear) * wet : 1) * (0.00035 + 0.0065 * k * slipSum * Math.min(1, speed / 50) + 0.02 * (c.lockF + c.spinR)) * (c.surface >= 2 ? 1.5 : 1));
  if (c.fuel > 0) c.fuel = Math.max(0, c.fuel - c.u * dt * (c.burn || 0) * (0.35 + 0.65 * thr) * (c.mode === 2 ? 1.08 : c.mode === 0 ? 0.9 : 1));
  if (c.tt) { heatTyres(c, dt, af, ar, 0, wet, comp); if (c.lockF && speed > 14) c.flat = Math.min(1, c.flat + dt * 0.55);
    // blocked radiators make the engine run hot, and a hot engine wears itself out
    const want = 101 + 34 * Math.max(P9.pl, P9.pr) + (thr > 0.9 ? 5 : 0) + 8 * c.draft - Math.min(6, speed * 0.08); c.engT += (want - c.engT) * dt * 0.06; if (c.engT > 122) P9.eng = Math.min(1, P9.eng + dt * (c.engT - 122) * 0.00035); }
  c.wheelSpin += (c.lockF ? 0 : c.u / 0.345) * dt;
  c.pitch += (clamp(-c.ax * 0.0002, -0.012, 0.012) - c.pitch) * Math.min(1, dt * 8);
  c.roll += (clamp(c.ay * 0.00014, -0.008, 0.008) - c.roll) * Math.min(1, dt * 8);
  c.slopeF = slope; c.slopeS = slopeSide;
}
