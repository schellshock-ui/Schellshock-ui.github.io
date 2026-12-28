// AI drivers: follow the racing line, brake for corners, draft, overtake, avoid contact and make pit stops.
import { CAR } from './config.js';
import { HW } from './track.js';
import { maxSteer, tyreGrip } from './physics.js';
import { clamp, lerp, smooth } from './shared.js';

export const PIT_LANE_D = 12.4, PIT_BOX_D = 17.6;
export const boxX = (team) => -225 + team * 50;

export function makeDriver(pace, seed) {
  return { pace, off: 0, targetOff: 0, seed, mistake: 0, nextMistake: 25 + (seed * 37 % 60), launch: 0.75 + ((seed * 13) % 10) / 40, pit: false, pitLap: -1, adj: 1, press: 0, defT: 0, defC: 0, trick: 0, lockT: 0, wideT: 0,
    guts: 0.35 + ((seed * 31) % 13) / 20, calm: 0.4 + ((seed * 17) % 11) / 18 };        // guts: how hard they defend and how sneaky they attack, calm: how well they cope with pressure
}

// Where to be in the pit lane, and how fast. Returns null when the car is not near the pits.
function pitRoute(c, drv, track, out) {
  if (!drv.pit || !track.onStraight(c.idx)) return null;
  const x = c.x, box = drv.box === undefined ? boxX(c.team) : drv.box;
  const pathD = (px) => {
    if (px < -300) return lerp(5, PIT_LANE_D, smooth(-405, -312, px));
    if (px >= 285) return lerp(PIT_LANE_D, 4, smooth(288, 372, px));
    if (!c.pitDone) return lerp(PIT_LANE_D, PIT_BOX_D, smooth(box - 34, box - 10, px));
    return lerp(PIT_BOX_D, PIT_LANE_D, smooth(box + 6, box + 28, px));
  };
  if (x > 374) { drv.pit = false; return null; }
  let v = 1e9; out.stop = false;
  if (x < -270) v = Math.sqrt(441 + 2 * (track.wetAt(c.idx, c.d) > 0.2 ? 3.4 : 6) * Math.max(0, -300 - x));
  else if (x < 276) v = 21.5;
  if (!c.pitDone && x > -300 && x < box + 12) {
    const left = box - x;
    if (left < 0.8) out.stop = true; else v = Math.min(v, Math.sqrt(2 * 5 * (left - 0.4)) + 0.6);
  }
  out.v = v; out.path = pathD; return out;
}
const _pr = {};
const inpBrake = (c) => c.brake || 0;

export function aiControl(c, drv, track, cars, dt, inp, raceTime) {
  const n = track.n, ds = track.ds, W = track.W;
  const speed = Math.max(c.u, 0);
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  const pr = pitRoute(c, drv, track, _pr), wetHere = Math.max(track.wetAt(c.idx, c.d), track.wetAt(track.W(c.idx + 14 + Math.round(speed * 0.5))));

  // ---- traffic
  let vCap = 1e9, wantOff = 0, busy = false, slot = 1e9;
  const Lt = track.length;
  for (let k = 0; k < cars.length; k++) {
    const o = cars[k];
    if (o === c || o.inPit !== c.inPit && !(pr && c.x < 0 && o.inPit) || o.removed || o.ghostT > 0) continue;           // the pit wall separates the two lanes
    let rel = o.dist - c.dist;
    rel = ((rel % Lt) + Lt * 1.5) % Lt - Lt * 0.5;
    const slow = o.u < 16 && speed > 24;                    // a crashed or crawling car: see it early, steer round it, lift
    if (rel < -7 || rel > (slow ? 230 : Math.max(60, (speed - o.u) * 3.6))) continue;         // the bigger the speed difference, the further ahead they look
    const dd = o.d - c.d;
    if (pr) {                                              // in the pits: queue behind whoever is on your path, drive past everybody else
      if (rel > 3.4 && Math.abs(o.d - pr.path(o.x)) < 2.35) vCap = Math.min(vCap, Math.sqrt(Math.max(o.u, 0) ** 2 + 2 * 7.5 * Math.max(0, rel - 7.2 - speed * 0.05)));
      continue;
    }
    if (slow && rel > 5 && !pr && Math.abs(o.d) < HW + 1.5) {
      const at = track.line[o.idx], side = o.d > at + 0.3 ? -1 : o.d < at - 0.3 ? 1 : (o.d > 0 ? -1 : 1);
      if (Math.abs(o.d - at) < 3.6) { wantOff = clamp(o.d + side * 4.2, -(HW - 1.4), HW - 1.4) - at; busy = true; slot = 0; }
      vCap = Math.min(vCap, Math.max(o.retired ? 26 : 18, Math.sqrt(400 + 2 * 11 * Math.max(0, rel - 30))) + (Math.abs(dd) > 3 ? 12 : 0)); continue;
    }
    if (rel > 4.2) {
      const closing = speed - o.u;
      if (Math.abs(dd) < (speed - o.u > 18 ? 3.4 : 2.3)) {
        // never arrive faster than the gap allows
        const gap = Math.max(0, rel - 6.8 - speed * 0.05);
        vCap = Math.min(vCap, Math.max(pr ? 0 : 5, Math.sqrt(Math.max(o.u, 0) ** 2 + 2 * 11 * gap)));
        if (!drv.noPass && rel < slot && rel < 34 && closing > -1.5 && !pr) {
          if (drv.trick <= 0 && rel < 20 && drv.guts > 0.5) drv.trick = 7 + (drv.seed % 5);                       // sell a move to one side, then switch
          const fake = drv.guts > 0.5 && drv.trick > 6.3 + (drv.seed % 5) ? -1 : 1, side = fake * (Math.abs(dd) > 0.5 && fake > 0 ? -Math.sign(dd) : (o.d > track.line[c.idx] ? -1 : 1));
          let tgt = o.d + side * 2.8;
          if (Math.abs(tgt) > HW - 1.4) tgt = o.d - side * 2.8;
          wantOff = clamp(tgt, -(HW - 1.4), HW - 1.4) - track.line[c.idx]; busy = true; slot = rel;
        }
      }
    } else if (Math.abs(dd) < 3.2 && !pr) {                 // alongside: hold a lane and leave room
      const tgt = clamp(o.d - Math.sign(dd || (c.id - o.id)) * 2.9, -(HW - 1.4), HW - 1.4);
      wantOff = tgt - track.line[c.idx]; busy = true; slot = 0;
      if (rel > 0 && Math.abs(dd) < 2.1) vCap = Math.min(vCap, Math.max(4, o.u - 1.5));
    }
  }
  // broken wings and wheels on the road: see them early and go round
  if (!pr && track.haz) for (const h of track.haz) { if (h.held) continue; const rel = ((h.i - c.idx + n) % n) * ds; if (rel < 3 || rel > 50 + speed * 1.3 || rel > slot + 12) continue; const at = track.line[h.i], me = at + drv.off; if (Math.abs(h.d) > HW || Math.abs(h.d - me) > 2.3) continue; const side = h.d > 3.4 ? -1 : h.d < -3.4 ? 1 : me >= h.d ? 1 : -1; wantOff = clamp(h.d + side * 2.9, -(HW - 1.3), HW - 1.3) - at; busy = true; slot = Math.min(slot, rel * 0.2); }
  // lapped cars get out of the way when the leaders come through
  if (!pr && raceTime > 20) for (const o of cars) { if (o === c || o.lap <= c.lap || o.retired || o.inPit) continue; let rel = o.dist - c.dist; rel = ((rel % Lt) + Lt * 1.5) % Lt - Lt * 0.5; if (rel < -5 && rel > -32) { wantOff = (o.d > c.d ? -(HW - 1.7) : HW - 1.7) - track.line[c.idx]; busy = true; slot = 1; vCap = Math.min(vCap, Math.max(20, o.u * 0.96)); } }
  // ---- defending: one clear move to the inside before the corner, then hold it. Pressure from behind causes mistakes.
  drv.trick -= dt; drv.defT -= dt; drv.defC -= dt; let chased = null, chR = -99;
  if (!pr && raceTime > 12 && !drv.noPass && !c.inPit) for (const o of cars) { if (o === c || o.retired || o.finished || o.inPit || o.lap !== c.lap && Math.abs(o.dist - c.dist) > 200) continue; let rel = o.dist - c.dist; rel = ((rel % Lt) + Lt * 1.5) % Lt - Lt * 0.5; if (rel < -6 && rel > -24 && rel > chR) { chR = rel; chased = o; } }
  if (chased) {
    const mine = chased.isPlayer && drv.fight ? drv.fight : 0, will = Math.max(drv.guts, mine), td = track.turnD[c.idx];
    if (!busy && drv.defT <= 0 && drv.defC <= 0 && chR < -9.5 && td > 75 && td < 230 && speed > 38 && chased.u > speed - 2 && will > 0.45) { drv.defT = 2.6 + will * 1.4; drv.defC = 9; }
    if (!busy && drv.defT > 0 && (chR < -8 || Math.abs(chased.d - c.d) < 1.2)) { wantOff = (track.turnS[c.idx] * (HW - 2.2) * (0.55 + 0.45 * will) - track.line[c.idx]) * (td < 25 ? 0.35 : 0.85); busy = true; }
    else if (!busy && mine) { wantOff = (clamp(chased.d, -(HW - 1.6), HW - 1.6) - track.line[c.idx]) * 0.75 * mine; busy = true; }
    drv.press += dt * (chR > -14 ? 1.5 : 0.7);
    if (drv.press > 9 + drv.calm * 34) { drv.press = 0; drv.slips = (drv.slips || 0) + 1; if ((drv.seed + drv.slips) % 2) drv.lockT = 0.7; else drv.wideT = 1.5; }
  } else drv.press = Math.max(0, drv.press - dt * 0.5);
  drv.lockT -= dt; drv.wideT -= dt; if (c.pullLock !== undefined || drv.lockT > 0) { const l = drv.lockT > 0 && inpBrake(c) > 0.3; c.abs = l ? 0 : 1; c.pullLock = l; }
  if (drv.weave) { wantOff = Math.sin(raceTime * 0 + c.dist * 0.055 + c.id) * 1.7; busy = true; }
  drv.targetOff = busy ? wantOff : 0;
  const rate = (slot === 0 ? 5.5 : 3.4) * dt;
  drv.off += clamp(drv.targetOff - drv.off, -rate, rate);

  // ---- steering: pure pursuit toward a point on the (offset) racing line
  const Ld = 7.5 + speed * (0.30 - 0.06 * (drv.sharp || 0));
  const j = W(c.idx + Math.round(Ld / ds));
  let dT;
  if (pr) dT = pr.path(c.x + Ld);
  else dT = clamp(track.line[j] + drv.off * (1 - Math.min(0.4, Math.abs(track.lk[j]) * 16)), -(HW - 1.3), HW - 1.3);
  if (!pr && drv.sharp && speed > 18) { const e = c.d - clamp(track.line[c.idx] + drv.off, -(HW - 1.3), HW - 1.3); dT -= clamp(e, -3, 3) * 0.75 * drv.sharp; }      // drifting wide of the line: aim tighter to hold it
  const tx = track.px[j] + track.nx[j] * dT - c.x, tz = track.pz[j] + track.nz[j] * dT - c.z;
  const lf = tx * fx + tz * fz, ll = tx * fz - tz * fx;
  const curv = 2 * ll / (lf * lf + ll * ll + 1e-6);
  const delta = Math.atan(CAR.L * curv) + c.v * 0.02;
  inp.steer = clamp(delta / maxSteer(speed), -1, 1);

  // ---- speed
  drv.nextMistake -= dt;
  if (drv.nextMistake < 0) { drv.mistake = 0.5 + ((drv.seed * 7) % 5) * 0.12; drv.nextMistake = 45 + ((drv.seed * 53 + Math.floor(raceTime)) % 80); }
  drv.mistake = Math.max(0, drv.mistake - dt);
  const la = Math.round((speed * 0.22 + 3) / ds);
  let vT = 1e9;
  const gr = tyreGrip(c.compound, wetHere || 0);
  // fast corners lean on downforce, which multiplies tyre grip, so they lose more speed in the wet
  const sh = drv.sharp || 0, away = Math.abs(c.d - track.line[c.idx]), wide = pr ? 0 : clamp((lerp(away, Math.max(Math.abs(drv.off), away - 2.2), Math.min(1, sh * 1.6)) - 1.5) / 2.6, 0, 1);      // good drivers only back off when they chose another line, not for a metre of drift
  const q9 = drv.sharp ? drv.sharp * (1 - 0.75 * clamp((c.wear - 0.45) / 0.4, 0, 1)) * (gr < 0.97 ? 0.8 : 1) : 0;
  const cornerV = (i) => { const b = q9 ? track.vt[i] + (track.vq[i] - track.vt[i]) * q9 : track.vt[i], v = wide ? Math.min(b, lerp(b, track.vo[i], wide)) : b; return Math.abs(track.lk[i]) > 0.002 ? v * Math.pow(gr, 0.5 + 0.45 * smooth(40, 75, v)) : v; };
  for (let q = 0; q <= la; q += 2) vT = Math.min(vT, cornerV(W(c.idx + q)));
  if (gr < 0.97) for (let q = la; q * ds < 60 + speed * 2; q += 4) { const v = cornerV(W(c.idx + q)); vT = Math.min(vT, Math.sqrt(v * v + 2 * 11 * gr * (q - la) * ds)); }
  const wearK = c.wear < 0.7 ? c.wear * 0.035 : 0.025 + (c.wear - 0.7) * 0.25;
  // off the ideal line the corner is tighter, so carry a little less speed
  const offLine = (1 - 0.8 * Math.min(1, sh * 1.4)) * Math.min(4, away) * Math.min(1, Math.abs(track.lk[c.idx]) * 90) * 0.022;
  const lid = (track.theme.quick ? 1.015 : 1.045) - (slot < 14 ? 0.035 : 0), pace = drv.pace > lid ? lerp(drv.pace, lid, smooth(56, 76, vT)) : drv.pace;                // flat-out corners leave no margin to push harder
  vT *= pace * drv.adj * (1 - 0.2 * c.punct) * (1 - wearK) * (1 - offLine) * (drv.wideT > 0 ? 1.075 : drv.mistake > 0 ? 1.03 : 1);
  if (raceTime < 34) vT *= lerp(0.92 + 0.04 * (drv.sharp || 0), 1, smooth(12, 34 - 12 * (drv.sharp || 0), raceTime));                            // cold tyres and a full pack: careful into turn one
  if (c.surface === 2 || c.surface === 3) vT = Math.min(vT, 30);
  { const p = c.parts; vT *= 1 - 0.14 * c.damage - 0.07 * p.floor - 0.06 * Math.max(p.s0, p.s1, p.s2, p.s3) - 0.05 * Math.max(p.fwl, p.fwr) - 0.04 * p.rw; }
  if (track.yellow) { const a = (track.yellow.idx - c.idx + n) % n; if (a * ds < 260) vT = Math.min(vT * 0.85, Math.max(32, Math.sqrt(1300 + 2 * 14 * Math.max(0, a * ds - 45)))); }
  // DRS: open it whenever it is allowed and the road ahead is clear and straight
  c.drsOn = c.drsOk >= 0 && track.inZone(c.idx) === c.drsOk && Math.abs(c.steer) < 0.05 && inpBrake(c) < 0.05;
  if (c.drs > 0.4 && track.vt[W(c.idx + Math.round(110 / ds))] > track.vt[c.idx] - 0.5) vT += 5;
  vT = Math.min(vT, vCap, c.vLimit);
  if (pr) vT = Math.min(vT, pr.v);
  const err = vT - speed;
  if (err > 1.5) { inp.throttle = 1; inp.brake = 0; }
  else if (err > -0.8) { inp.throttle = clamp(0.35 + err * 0.4, 0, 1); inp.brake = 0; }
  else { inp.throttle = 0; inp.brake = clamp(-err * 0.45, 0, 1); }
  if (drv.sharp && !pr && inp.brake > 0.3) { const lat = clamp(speed * speed * Math.abs(track.lk[c.idx]) / (1.55 * gr * (9.81 + 0.0033 * speed * speed)), 0, 1); inp.brake = Math.min(inp.brake, lerp(1, Math.max(0.3, Math.sqrt(1 - lat * lat)), drv.sharp)); }      // trail off the brakes as the car turns in
  if (pr && pr.stop) { inp.throttle = 0; inp.brake = 1; }
  if (Math.abs(c.v) > 2.2) inp.throttle *= 0.4;             // ease off if the car is sliding
  inp.boost = err > 6 && speed > 45 && c.battery > (chased || slot < 30 ? 0.3 - 0.2 * (drv.sharp || 0) : 0.3) && !pr;
  inp.reverse = 0;
  return inp;
}

// Steering help for the player: follows the shape of the racing line from wherever the car already is.
export function steerAssist(c, track, own = 0) {
  const speed = Math.max(c.u, 0), Ld = 8 + speed * 0.34;
  const j = track.W(c.idx + Math.round(Ld / track.ds));
  const dT = clamp(track.line[j] + (c.d - track.line[c.idx]) * 0.65 * Math.min(1, own * 2) * (1 - smooth(3.6, 6.2, Math.abs(c.d))), -(HW - 1.3), HW - 1.3);
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  const tx = track.px[j] + track.nx[j] * dT - c.x, tz = track.pz[j] + track.nz[j] * dT - c.z;
  const lf = tx * fx + tz * fz, ll = tx * fz - tz * fx;
  if (lf < 0) return 0;                                     // facing the wrong way: no help
  return clamp((Math.atan(CAR.L * 2 * ll / (lf * lf + ll * ll + 1e-6)) + c.v * 0.02) / maxSteer(speed), -1, 1);
}
