// Crash physics: what an impact does to a car. Speeds in m/s, measured straight into the obstacle.
import { clamp } from './shared.js';

// 128/256: left or right half of the front wing gone, 512: a piece of it hangs and drags, 1024: loose floor, 2048: engine smoking, 4096: broken in two
export const FWL = 128, FWR = 256, DRAG = 512, FLOOR = 1024, SMOKE = 2048, SPLIT = 4096;
export const FW = 1, RW = 2, FIRE = 64, WHEEL = { fl: 4, fr: 8, rl: 16, rr: 32 };
// every part from 0 (new) to 1 (finished). l and r are the car's own left and right
export const freshParts = () => ({ fwl: 0, fwr: 0, rw: 0, floor: 0, pl: 0, pr: 0, s0: 0, s1: 0, s2: 0, s3: 0, gear: 0, eng: 0 });
export const NAMES = { fw: 'Front wing', rw: 'Rear wing', floor: 'Floor', pod: 'Sidepods', susp: 'Suspension', gear: 'Gearbox', eng: 'Engine' };
export const summary = (p) => ({ fw: Math.max(p.fwl, p.fwr), rw: p.rw, floor: p.floor, pod: Math.max(p.pl, p.pr), susp: Math.max(p.s0, p.s1, p.s2, p.s3), gear: p.gear, eng: p.eng });
export const freshDamage = () => ({ parts: freshParts(),  damage: 0, brk: 0, crush: [0, 0, 0, 0], bent: 0, hop: 0, vy: 0, tumble: 0, tumbleV: 0, retired: false, stopT: 0, removed: false, imp: 0, impX: 0, impZ: 0, _impT: 0 });
// a pit stop swaps wings and bodywork. The engine and gearbox are sealed, so half of that damage stays with you.
export const repair = (c, all = true) => { const r = c.retired, p = c.parts, w = !all; const keep = { gear: p ? p.gear * 0.5 : 0, eng: p ? p.eng * 0.5 : 0 }, fw = w && p ? { fwl: p.fwl, fwr: p.fwr, b: c.brk & (FW | FWL | FWR | DRAG), k: c.crush[0] } : null; Object.assign(c, freshDamage()); c.retired = r; Object.assign(c.parts, keep); if (fw) { c.parts.fwl = fw.fwl; c.parts.fwr = fw.fwr; c.brk |= fw.b; c.crush[0] = fw.k; total(c); } };
const hurt = (p, k, v) => { p[k] = Math.min(1, p[k] + v); };
export const total = (c) => { c.damage = clamp(0.45 * c.crush[0] + 0.35 * c.crush[1] + 0.3 * (c.crush[2] + c.crush[3]) + (c.brk & FW ? 0.25 : c.brk & (FWL | FWR) ? 0.13 : 0) + (c.brk & RW ? 0.35 : 0) + 0.1 * c.parts.floor, 0, 1); };

// note the hardest hit of this step; race.js hands it to applyImpact afterwards
export function noteImpact(c, v, dx, dz) { if (v > c.imp) { c.imp = v; c.impX = dx; c.impZ = dz; } }

// mode 0 off, 1 light (parts break, never ends your race), 2 full. Returns 'dnf', 'part', 'hit' or null.
export function applyImpact(c, mode, fatal = 18, min = 5) {
  const v = c.imp; c.imp = 0;
  if (!mode || v < min || (c._impT > 0 && v < c._impV + 6)) return null;      // the same bump counts once, a much harder one right after it still counts
  c._impT = 0.15; c._impV = v;
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi), f = c.impX * fx + c.impZ * fz, l = c.impX * fz - c.impZ * fx;
  const sev = (v - 1.5) / 27, k = f > 0.55 ? 0 : f < -0.55 ? 1 : l > 0 ? 2 : 3;
  c.crush[k] = Math.min(1, c.crush[k] + 0.03 + sev * (k < 2 ? 1.15 : 0.95));
  let out = 'hit'; const p = c.parts, R = Math.random;
  const breakOff = (bit) => { if (!(c.brk & bit)) { c.brk |= bit; out = 'part'; } };
  // spread the hit over the parts that took it
  if (k === 0) { const a = clamp(0.5 + l * 0.9, 0, 1), s2 = 0.1 + sev * 2.1; hurt(p, 'fwl', s2 * (0.25 + 0.75 * a)); hurt(p, 'fwr', s2 * (1 - 0.75 * a)); hurt(p, l > 0 ? 's0' : 's1', sev * 0.7); if (v > 14) hurt(p, 'floor', sev * 0.5); }
  else if (k === 1) { hurt(p, 'rw', 0.05 + sev * 1.3); hurt(p, 'gear', sev * 0.9); hurt(p, 'floor', sev * 0.7); if (v > 13) hurt(p, 'eng', sev * 0.4); hurt(p, l > 0 ? 's2' : 's3', sev * 0.5); }
  else { const L = l > 0; hurt(p, L ? 'pl' : 'pr', 0.04 + sev * 1.2); hurt(p, 'floor', 0.03 + sev * 0.8); hurt(p, f > -0.1 ? (L ? 's0' : 's1') : (L ? 's2' : 's3'), sev * 1.2); if (f > 0.15) hurt(p, L ? 'fwl' : 'fwr', 0.05 + sev * 1.3); }
  // the front wing goes one side at a time, and sometimes a piece stays on and drags along the road
  if (!(c.brk & FW)) { for (const [n, b] of [['fwl', FWL], ['fwr', FWR]]) if (p[n] > 0.36) { const was = c.brk; breakOff(b); if (!(was & b) && R() < 0.35) c.brk |= DRAG; } if (c.brk & FWL && c.brk & FWR && (c.crush[0] > 0.24 || p.fwl + p.fwr > 1.3)) { c.brk &= ~(FWL | FWR | DRAG); breakOff(FW); } }
  if (p.floor > 0.45) breakOff(FLOOR);
  if (k === 0 && c.crush[0] > 0.3) { c.brk &= ~(FWL | FWR | DRAG); breakOff(FW); }
  if (k === 1 && c.crush[1] > 0.3) breakOff(RW);
  if (k > 1) { c.bent = clamp(c.bent + (l > 0 ? 1 : -1) * sev * 0.6, -1, 1); }
  // a really hard hit rips a wheel off, throws the car into a spin and can lift it off the ground
  let dnf = false;
  if (v > fatal) { const side = l > 0 ? 'l' : 'r', end = f >= 0 ? 'f' : 'r'; if (mode === 2) { breakOff(WHEEL[end + side]); dnf = true; if (v > 42 && k > 0) { c.brk |= SPLIT | WHEEL.rl | WHEEL.rr; } if (v > fatal + 3 || Math.random() < 0.45) c.brk |= FIRE; } }      // ruptured fuel line: the wreck burns
  if (v > 13) { c.vy = Math.max(c.vy, Math.min(5.5, (v - 11) * 0.24)); c.tumbleV += (l > 0 ? -1 : 1) * Math.min(4.2, (v - 11) * 0.13) * (0.4 + Math.abs(l)); c.r += (l > 0 ? 1 : -1) * f * Math.min(2.5, v * 0.07); }
  total(c);
  if (mode === 2 && ((c.damage >= 0.97 && v > 15) || dnf)) { c.retired = true; return 'dnf'; }
  if (mode === 1) c.damage = Math.min(0.75, c.damage);
  return out;
}

// flight and landing after a big hit
export function stepWreck(c, dt) {
  if (c._impT > 0) c._impT -= dt;
  if (!c.hop && !c.vy && !c.tumble && !c.tumbleV) return;
  c.vy -= 9.81 * dt; c.hop += c.vy * dt;
  if (c.hop <= 0) {
    c.hop = 0; if (c.vy < -1.4) { c.vy *= -0.28; c.tumbleV *= 0.55; } else c.vy = 0;
    // on the ground the car rocks back onto its wheels, or settles upside down after a full roll
    const rest = Math.round(c.tumble / Math.PI) * Math.PI;
    c.tumbleV += (rest - c.tumble) * 60 * dt; c.tumbleV *= Math.max(0, 1 - dt * 7);
    if (Math.abs(c.tumble - rest) < 0.01 && Math.abs(c.tumbleV) < 0.05) { c.tumble = rest; c.tumbleV = 0; }
  }
  c.tumble += c.tumbleV * dt;
}
export const upsideDown = (c) => Math.cos(c.tumble) < -0.3;
