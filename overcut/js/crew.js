// Pit crews: jointed mechanics with wheel guns, jacks and tyre carriers, garage staff, spare cars and the release light.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { suitMaterial, torso, leg, arm, helmet, loft, rod, ball, box, merge } from './figures.js';
import { letteringTexture } from './car.js';
import { TEAMS } from './config.js';
import { boxX } from './ai.js';
import { rng, U, clamp, smooth, lerp } from './shared.js';

const BOX_D = 17.6, _A = new THREE.Vector3(), _B = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0), _W = new THREE.Color(1, 1, 1);
// ---- poses. Body and arms are separate so the arms can work on their own
const KNEEL = merge([...torso([0, 0.5, -0.12], [0, 0.95, 0.06]), ...leg([0.1, 0.48, -0.08], [0.18, 0.52, 0.32], [0.18, 0, 0.27]), ...leg([-0.1, 0.48, -0.08], [-0.16, 0.09, 0.2], [-0.16, 0, -0.26]), ...helmet(0, 1.18, 0.12, 1, 14)]);
const STAND = merge([...torso([0, 0.93, 0], [0, 1.4, 0.03]), ...leg([0.1, 0.92, 0], [0.13, 0.5, 0.05], [0.14, 0, 0]), ...leg([-0.1, 0.92, 0], [-0.13, 0.5, 0.03], [-0.14, 0, -0.04]), ...helmet(0, 1.63, 0.05, 1, 14)]);
const LUNGE = merge([...torso([0, 0.8, -0.1], [0, 1.2, 0.14]), ...leg([0.1, 0.8, -0.1], [0.17, 0.5, 0.25], [0.18, 0, 0.2]), ...leg([-0.1, 0.8, -0.1], [-0.15, 0.42, -0.25], [-0.17, 0, -0.55]), ...helmet(0, 1.42, 0.24, 1, 14)]);
// arms reach along +z from the shoulders; the group turns about the shoulder line
const arms = (hx, extra = []) => merge([1, -1].flatMap((x) => arm([x * 0.19, 0, 0], [x * 0.27, -0.13, 0.25], [x * hx, -0.08, 0.52])).concat(extra));
const hose = [[0, -0.05, 0.42], [0, 0.12, 0.2], [0, 0.55, 0.05], [0, 1.1, -0.08], [0, 1.9, -0.1]].map((p) => [...p, 0.015]);
const GUN = arms(0.06, [loft([[0, -0.06, 0.4, 0.05], [0, -0.06, 0.46, 0.066], [0, -0.06, 0.62, 0.062], [0, -0.06, 0.7, 0.05], [0, -0.06, 0.75, 0.04]], 1, 12), rod([0, -0.06, 0.74], [0, -0.06, 0.85], 0.036, 0.048, 3, 12), loft([[0, -0.08, 0.5, 0.026, 0.034], [0, -0.17, 0.48, 0.022, 0.03], [0, -0.27, 0.45, 0.028, 0.036]], 1, 8), loft(hose, 6, 6), rod([0, -0.06, 0.6], [0, -0.06, 0.63], 0.066, 0.066, 6, 12)]);
const CARRY = arms(0.3), REST = arms(0.16), JACK = arms(0.12, [rod([-0.16, -0.08, 0.54], [0.16, -0.08, 0.54], 0.02, 0.02, 1, 8), rod([0, -0.08, 0.54], [0, -0.78, 0.98], 0.026, 0.026, 3), box(0.5, 0.06, 0.34, 0, -0.84, 1.12, 3), box(0.4, 0.035, 0.26, 0, -0.795, 1.12, 1), rod([-0.31, -0.76, 1.24], [0.31, -0.76, 1.24], 0.035, 0.035, 6, 10), rod([0.24, -0.86, 1.0], [0.3, -0.86, 1.0], 0.07, 0.07, 1, 14), rod([-0.3, -0.86, 1.0], [-0.24, -0.86, 1.0], 0.07, 0.07, 1, 14)]);
const PARTS = { kneel: [KNEEL, 0.95, 0.06], stand: [STAND, 1.36, 0.03], lunge: [LUNGE, 1.17, 0.14] };
// garage staff are only ever seen from the lane, so they use a simple figure
const staffBody = () => merge([rod([0, 0.86, 0], [0, 1.42, 0.02], 0.15, 0.19, 0, 7), rod([0.11, 0.05, 0], [0.1, 0.92, 0], 0.06, 0.09, 0, 5), rod([-0.11, 0.05, 0], [-0.1, 0.92, 0], 0.06, 0.09, 0, 5), rod([0.22, 1.38, 0.02], [0.2, 1.05, 0.26], 0.06, 0.05, 0, 5), rod([-0.22, 1.38, 0.02], [-0.2, 1.05, 0.26], 0.06, 0.05, 0, 5), box(0.12, 0.1, 0.28, 0.11, 0.05, 0.05, 1), box(0.12, 0.1, 0.28, -0.11, 0.05, 0.05, 1), ball([0, 1.63, 0.04], 0.13, 2, 0.93, 1, 1.1, 8), box(0.2, 0.06, 0.05, 0, 1.64, 0.155, 4)]);

// ---- one crew: 12 on the wheels, two jacks, two steadying the car, one on the release light
class Crew {
  constructor(scene, assets, wheelMat) {
    const g = this.g = new THREE.Group(); g.visible = false; scene.add(g); this.mat = suitMaterial(); this.men = []; this.c = null; this.team = -1; this.k = 0; this.out = 0;
    const man = (role, pose, armGeo, x, z, look, extra = {}) => { const m = new THREE.Group(), [body, ay, az] = PARTS[pose], b = new THREE.Mesh(body, this.mat), a = new THREE.Mesh(armGeo, this.mat); b.castShadow = a.castShadow = true; a.position.set(0, ay, az); m.add(b, a); m.rotation.y = look; g.add(m); const q = { m, a, role, x, z, look, ph: this.men.length * 1.7, ...extra }; this.men.push(q); return q; };
    this.wheels = [];
    for (const s of [1, -1]) for (const e of [1, -1]) {
      const z = e * 1.8, k = (e > 0 ? 0 : 2) + (s > 0 ? 0 : 1), key = ['fl', 'fr', 'rl', 'rr'][k], face = -s * Math.PI / 2;
      man('gun', 'kneel', GUN, s * 1.82, z, face, { s }); man('off', 'lunge', CARRY, s * 2.05, z + 0.78, face - s * 0.35, { s, e: 1 }); man('on', 'lunge', CARRY, s * 2.05, z - 0.78, face + s * 0.35, { s, e: -1 });
      const w = [0, 1].map(() => { const o = new THREE.Mesh(assets.lods.mid.wheels[key], wheelMat); o.castShadow = true; g.add(o); return o; }); this.wheels.push({ s, z, old: w[0], neu: w[1], hub: assets.lods.mid.wheelPos[key] });
    }
    man('front', 'stand', JACK, 0, 4.0, Math.PI); man('rear', 'stand', JACK, 0, -4.1, 0); man('hold', 'stand', REST, 1.35, 0.1, -Math.PI / 2, { s: 1 }); man('hold', 'stand', REST, -1.35, 0.1, Math.PI / 2, { s: -1 }); man('lead', 'stand', REST, -2.7, 4.6, Math.PI * 0.72);
    // release light hanging from the boom
    this.red = new THREE.MeshBasicMaterial({ color: 0x300000 }); this.green = new THREE.MeshBasicMaterial({ color: 0x002008 }); const h = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.14), new THREE.MeshStandardMaterial({ color: 0x101316, roughness: 0.5 })); h.position.set(0, 1.95, 4.75); g.add(h);
    for (const [x, m] of [[0.15, this.red], [-0.15, this.green]]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.105, 20).rotateY(Math.PI), m); l.position.set(x, 1.95, 4.67); g.add(l); }
  }
  assign(c, x) { this.c = c; this.team = c.team; this.done = false; this.t = 0; this.len = 0; const T = TEAMS[c.team], u = this.mat.userData.u; u.uSuit.value.set(T.c1).multiplyScalar(0.85); u.uTrim.value.set(T.c3); u.uHel.value.set(T.c3).lerp(_W, 0.12); u.uText.value = letteringTexture((T.mark || T.name.split(' ')[0]).toUpperCase(), 0, T.short); { const c1 = u.uSuit.value; u.uInk.value.set(0.2126 * c1.r + 0.7152 * c1.g + 0.0722 * c1.b > 0.32 ? '#0b0c10' : '#ffffff'); } if (Math.abs(u.uHel.value.r - u.uTrim.value.r) < 0.2) u.uTrim.value.set(T.c1); this.g.position.set(x, c.y, c.pitTimer > 0 ? c.z : BOX_D); this.g.rotation.y = Math.PI / 2; this.k = 0; this.out = 0; this.g.visible = true; }
  update(dt, T) {
    const c = this.c; if (!c) return; const work = c.pitTimer > 0;
    if (work) { if (!this.len) { this.len = c.pitLen || c.pitTimer; this.g.position.set(c.x, c.y, c.z); this.g.rotation.y = c.psi; } this.done = true; }
    const u = work ? clamp(1 - c.pitTimer / this.len, 0, 1) : this.done ? 1 : 0, gone = this.done && !work && !(c.launchT > 0);
    if (gone) { this.out += dt; if (this.out > 2.6 || c.removed) { this.release(); return; } } this.k = Math.min(1, this.k + dt * 2.2);
    const back = smooth(0.3, 2.4, this.out), jk = smooth(0.02, 0.1, u) * (1 - smooth(0.84, 0.92, u));
    if (work || c.launchT > 0) { c.hop = 0.115 * jk; c.wheelOff = u > 0.26 && u < 0.56 ? 60 : 0; } else if (this.done) c.wheelOff = 0;
    const gunning = work && ((u > 0.07 && u < 0.25) || (u > 0.57 && u < 0.78));
    for (const q of this.men) {
      let x = q.x, z = q.z, ax = 0.35, dx = 0, y = 0; const idle = Math.sin(T * 2 + q.ph) * 0.02;
      if (q.role === 'gun') { const near = work ? Math.max(smooth(0.0, 0.07, u) * (1 - smooth(0.25, 0.3, u)), smooth(0.5, 0.57, u) * (1 - smooth(0.78, 0.84, u))) : 0; dx = -0.27 * near; ax = lerp(-0.25, 0.42, near) + (gunning ? Math.sin(T * 70 + q.ph) * 0.02 : 0); if (u > 0.84) ax = lerp(ax, -1.9, smooth(0.84, 0.9, u) * (1 - back)); }
      else if (q.role === 'off') { const f = smooth(0.2, 0.26, u) * (1 - smooth(0.28, 0.42, u)); dx = -0.42 * f + 0.45 * smooth(0.3, 0.46, u); z -= 0.5 * f; ax = 0.62; }
      else if (q.role === 'on') { const f = smooth(0.38, 0.54, u) * (1 - smooth(0.62, 0.74, u)); dx = -0.42 * f; z += 0.5 * f; ax = 0.62; }
      else if (q.role === 'front' || q.role === 'rear') { const d = q.role === 'front' ? -1 : 1, on = smooth(0.0, 0.06, u) * (1 - smooth(0.9, 0.98, u)); z += d * (q.role === 'front' ? 0.02 : 0.18) * on; ax = 0.05 + 0.32 * jk; if (q.role === 'front') { x += 1.9 * smooth(0.93, 1, u) * (this.done ? 1 : 0); z += 0.3 * smooth(0.93, 1, u); } }
      else if (q.role === 'hold') { dx = -0.45 * smooth(0.02, 0.1, u) * (1 - smooth(0.88, 0.96, u)); ax = 0.5; }
      else ax = u >= 1 && this.done ? -1.7 : 0.6;
      const away = q.s ? q.s * back * 1.1 : 0; x += (q.s || 0) * dx + away; y = Math.abs(Math.sin(T * 8 + q.ph)) * 0.03 * back;
      // they jog into place from the garage side as the car comes down the lane
      const e = 1 - smooth(0, 1, this.k); q.m.position.set(x - e * 3.2, y + idle * 0.3, z); q.a.rotation.x = ax + idle + e * 0.3; q.m.scale.setScalar(1);
    }
    for (const w of this.wheels) {
      const o = smooth(0.26, 0.42, u), n = smooth(0.42, 0.55, u), hx = w.hub.x, hz = w.hub.z, hy = w.hub.y + 0.115 * jk;
      w.old.visible = this.done && u > 0.26; w.old.position.set(lerp(hx, w.s * 2.0, o) + w.s * back * 1.1, lerp(hy, 0.62, o) - 0.27 * smooth(0.5, 0.65, u), lerp(hz, w.z + 0.95, o)); w.old.rotation.x = o * 1.2;
      w.neu.visible = u < 0.555; w.neu.position.set(lerp(w.s * 1.62, hx, n) - (1 - smooth(0, 1, this.k)) * 3.2, lerp(0.72, hy, n), lerp(w.z - 0.78, hz, n)); w.neu.rotation.x = 0;
    }
    const go = this.done && !work; this.red.color.setRGB(go ? 0.1 : 5, 0, 0); this.green.color.setRGB(0, go ? 4.5 : 0.05, go ? 1.2 : 0.02);
  }
  release() { if (this.c) this.c.wheelOff = 0; this.c = null; this.g.visible = false; }
}

export class PitCrews {
  constructor(scene, assets, wheelMat, liteMat) {
    this.pool = [0, 1, 2].map(() => new Crew(scene, assets, wheelMat)); const R = rng(41), M = new THREE.Matrix4(), q = new THREE.Quaternion(), C = new THREE.Color();
    // ---- garage staff, and a spare car on stands in every garage
    const N = 70, mat = suitMaterial(), body = staffBody(), im = this.staff = new THREE.InstancedMesh(body, mat, N);
    for (let i = 0; i < N; i++) { const t = i % 10, k = Math.floor(R() * 3), x = -225 + t * 50 - 15.6 + k * 15.6 + (R() - 0.5) * 9.5, z = 22.2 + R() * 2.4; q.setFromAxisAngle(_Y, Math.PI + (R() - 0.5) * 1.9); M.compose(_A.set(x, 0.05, z), q, _B.setScalar(0.95 + R() * 0.1)); im.setMatrixAt(i, M); im.setColorAt(i, C.set(TEAMS[t].c1).multiplyScalar(0.8)); }
    im.computeBoundingSphere(); scene.add(im);
    const cg = mergeGeometries([assets.lods.lo.body.clone()]), cm = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.35 }); cm.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * (0.18 + 0.5 * uNight);'); };
    const sp = this.spare = new THREE.InstancedMesh(cg, cm, 10); q.setFromAxisAngle(_Y, Math.PI); for (let t = 0; t < 10; t++) { M.compose(_A.set(-225 + t * 50, 0.32, 26.0), q, _B.setScalar(1)); sp.setMatrixAt(t, M); sp.setColorAt(t, C.set(TEAMS[t].c1)); } sp.computeBoundingSphere(); scene.add(sp);
  }
  reset() { for (const w of this.pool) w.release(); }
  update(race, camera, dt, on) {
    const near = Math.abs(camera.position.x) < 380 && camera.position.z > -40 && camera.position.z < 90; this.staff.visible = this.spare.visible = near; if (!on) return; const p = race.player;
    for (const c of race.cars) {
      if (c.removed || c.pitDone && !(c.pitTimer > 0) || !(c.pitTimer > 0 || (c.inPit && c.x > -300)) || this.pool.some((w) => w.c === c)) continue;
      if (c !== p && Math.abs(boxX(c.team) - camera.position.x) > 170) continue;
      let w = this.pool.find((a) => !a.c); if (!w && c === p) { w = this.pool[0]; w.release(); } if (w) w.assign(c, c.pitTimer > 0 ? c.x : c === p && race.pDrv.box !== undefined ? race.pDrv.box : boxX(c.team));
    }
    for (const w of this.pool) { if (w.c && !w.c.inPit && !w.done) w.release(); w.update(dt, U.uTime.value); }
  }
}
