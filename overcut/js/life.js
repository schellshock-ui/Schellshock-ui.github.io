// Life around the circuit: flag marshals, fans' flags, a TV helicopter, fireworks and confetti.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, canvasTexture, rng, clamp } from './shared.js';
import { HW, heightAt } from './track.js';
import { TEAMS } from './config.js';

const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
const FLAGS = { yellow: 0xffd400, blue: 0x1f6bff, green: 0x16c25a, red: 0xe01b1b };
const SHELLS = [[7, 2.2, 0.5], [0.8, 6, 3.6], [6, 5, 1.2], [2.2, 3, 8], [7, 0.9, 2.6], [5, 5.5, 6]];

export class Trackside {
  constructor(scene) { this.scene = scene; this.group = null; this.shells = 0; this.wait = 0; this.greenT = 0; this.cheer = 0; this._heli(); }

  build(track, rich) {
    if (this.group) { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.group.removeFromParent(); }
    const g = this.group = new THREE.Group(); this.scene.add(g); this.track = track; const R = rng(9);
    // ---- marshal posts: two people in orange behind the barrier, one holding a flag
    const man = (x) => [paint(new THREE.BoxGeometry(0.3, 0.8, 0.22).translate(x, 0.4, 0), '#23262b'), paint(new THREE.CapsuleGeometry(0.19, 0.4, 4, 10).translate(x, 1.12, 0), '#ff6a13'), paint(new THREE.BoxGeometry(0.4, 0.06, 0.4).translate(x, 1.05, 0), '#e8f2c8'), paint(new THREE.SphereGeometry(0.13, 12, 9).translate(x, 1.64, 0), '#c9936f'), paint(new THREE.SphereGeometry(0.14, 12, 6, 0, 6.3, 0, 1.5).translate(x, 1.67, 0), '#f3f4f0')];
    const body = mergeGeometries([...man(0), ...man(0.75), paint(new THREE.BoxGeometry(2.6, 0.9, 1.6).translate(0.3, -0.45, 0), '#8e959a'), paint(new THREE.CapsuleGeometry(0.06, 0.45, 4, 8).rotateZ(-0.9).translate(-0.32, 1.45, 0.05), '#ff6a13')]);
    this.posts = []; const N = 16;
    for (let k = 0; k < N; k++) { const i = Math.round((k + 0.4) * track.n / N) % track.n; const sd = track.onStraight(i) ? -1 : track.kappa[i] > 0 ? -1 : 1; this._post(g, track, i, sd, body, k); }
    this._post(g, track, 3, -1, body, N, true);
    // ---- supporters waving big flags in the main grandstands
    if (rich) {
      const F = 80, fg = new THREE.PlaneGeometry(2.1, 1.3, 8, 1).translate(1.05, 0, 0), m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * 1.7; float sw = sin(uTime * 3.0 + ph) * 0.8; transformed.z += sin(position.x * 3.2 - uTime * 9.0 + ph) * 0.16 * position.x; transformed.xy = vec2(position.x * cos(sw) - position.y * sin(sw), position.x * sin(sw) + position.y * cos(sw)) + vec2(0.0, 0.5);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * 0.45 * uNight;'); };
      const im = new THREE.InstancedMesh(fg, m, F), M = new THREE.Matrix4(), C = new THREE.Color(); im.frustumCulled = false;
      for (let i = 0; i < F; i++) { const r = Math.floor(R() * 20), x = [-250, -80, 90, 260][i % 4] + (R() - 0.5) * 140; M.makeTranslation(x, 1.6 + r * 0.5 + 1.8, -(HW + 9.5) - r * 0.85); im.setMatrixAt(i, M); const T = TEAMS[Math.floor(R() * TEAMS.length)]; im.setColorAt(i, C.set(R() < 0.6 ? T.c1 : T.c3)); }
      g.add(im);
    }
  }

  _post(g, track, i, sd, body, k, finish) {
    const d = sd * ((sd > 0 ? track.wl[i] : track.wr[i]) + (finish ? 0.9 : 1.5)), x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d, p = new THREE.Group();
    p.position.set(x, heightAt(x, z) + 0.95, z); if (track.tun[i] || track.brg[i] || track.seaAt(x, z) > 0.3) p.visible = false; p.rotation.y = Math.atan2(-track.nx[i] * sd, -track.nz[i] * sd);
    if (!this.bodyMat) this.bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    p.add(new THREE.Mesh(body, this.bodyMat));
    const arm = new THREE.Group(); arm.position.set(-0.5, 1.6, 0.12); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6).translate(0, 0.5, 0), this.bodyMat2 || (this.bodyMat2 = new THREE.MeshStandardMaterial({ color: 0xd8dcdf })));
    if (!this.chq) this.chq = canvasTexture(128, 96, (c) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 6; b++) { c.fillStyle = (a + b) % 2 ? '#101214' : '#f6f7f5'; c.fillRect(a * 16, b * 16, 16, 16); } });
    const fm = new THREE.MeshBasicMaterial({ color: 0xffd400, side: THREE.DoubleSide, map: finish ? this.chq : null });
    fm.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 5.0 - uTime * 12.0) * 0.13 * position.x;'); };
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.85, 10, 1).translate(0.58, 0.82, 0), fm); arm.add(pole, flag); arm.visible = false; p.add(arm); g.add(p);
    this.posts.push({ p, arm, fm, i, k, finish });
  }

  _heli() {
    const h = this.heli = new THREE.Group(), dark = '#1d2a2e', teal = '#38d6b4', geo = [
      paint(new THREE.SphereGeometry(1.35, 20, 14).scale(1, 0.95, 1.6), dark), paint(new THREE.CylinderGeometry(0.5, 0.16, 5, 12).rotateX(-Math.PI / 2).translate(0, 0.35, -4), dark), paint(new THREE.BoxGeometry(0.12, 1.5, 0.8).translate(0, 0.95, -6.3), teal), paint(new THREE.BoxGeometry(1.9, 0.08, 0.5).translate(0, 0.45, -5.6), dark),
      paint(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 8).translate(0, 1.55, -0.2), '#6d767b'), paint(new THREE.BoxGeometry(0.08, 0.08, 3.2).translate(0.95, -1.65, 0.1), '#6d767b'), paint(new THREE.BoxGeometry(0.08, 0.08, 3.2).translate(-0.95, -1.65, 0.1), '#6d767b'), paint(new THREE.SphereGeometry(0.36, 12, 10).translate(0, -1.05, 1.6), '#101315'),
      paint(new THREE.SphereGeometry(1.2, 18, 12, 0, 6.3, 0, 1.6).rotateX(0.9).scale(1, 0.95, 1.35).translate(0, 0.14, 0.56), '#0a1012')];
    h.add(new THREE.Mesh(mergeGeometries(geo), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 })));
    this.rotor = new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.26, 0.03, 5.4).translate(0, 0, 2.7).rotateY(k * Math.PI / 2))), new THREE.MeshBasicMaterial({ color: 0x15191b, transparent: true, opacity: 0.55 })); this.rotor.position.y = 1.95; h.add(this.rotor);
    this.blink = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.8, -6.3), new THREE.MeshBasicMaterial({ color: 0xff2010 })); h.add(this.blink);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 7, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); this.scene.add(this.beam);
    h.visible = this.beam.visible = false; this.scene.add(h); this.hp = new THREE.Vector3(0, 60, 60);
  }

  celebrate(t = 12) { this.shells = t; this.cheer = 1; }
  excite(k = 1) { this.cheer = Math.max(this.cheer, k); }

  update(dt, race, camera, night, fx, opt) {
    const tr = race.track, p = race.player, T = U.uTime.value;
    // ---- flags: yellow before an incident or behind the safety car, blue for the car being lapped, green on a restart
    this.greenT -= dt;
    for (const q of this.posts || []) {
      let kind = null; const ahead = (tr.yellow ? (tr.yellow.idx - q.i + tr.n) % tr.n : 1e9) * tr.ds;
      if (q.finish) kind = race.leaderFinished ? 'chequered' : null;
      else if (race.sc || ahead < 420) kind = 'yellow'; else if (p.blue && ((q.i - p.idx + tr.n) % tr.n) * tr.ds < 260) kind = 'blue'; else if (this.greenT > 0) kind = 'green';
      q.arm.visible = !!kind; if (!kind) continue; if (kind !== 'chequered') q.fm.color.setHex(FLAGS[kind]).multiplyScalar(1.1);
      const s = Math.sin(T * 6.5 + q.k * 1.3); q.arm.rotation.z = 0.35 + s * 0.75; q.arm.rotation.y = Math.cos(T * 3.2 + q.k) * 0.4;
    }
    // ---- helicopter: circles the leaders' fight, searchlight on at night
    const show = opt.heli && !race.solo; this.heli.visible = show; this.beam.visible = show && night > 0.4;
    if (show) {
      const a = T * 0.13, tx = p.x + Math.cos(a) * 62, tz = p.z + Math.sin(a) * 62 + 14, ty = p.y + 46 + Math.sin(T * 0.2) * 5, k = 1 - Math.exp(-dt * 0.9), ox = this.hp.x, oz = this.hp.z;
      if (Math.hypot(this.hp.x - tx, this.hp.z - tz) > 260) this.hp.set(tx, ty, tz); this.hp.x += (tx - this.hp.x) * k; this.hp.y += (ty - this.hp.y) * k; this.hp.z += (tz - this.hp.z) * k;
      this.heli.position.copy(this.hp); const vx = (this.hp.x - ox) / Math.max(dt, 1e-3), vz = (this.hp.z - oz) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vz); if (sp > 1) { const y = Math.atan2(vx, vz); let d = y - this.heli.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.heli.rotation.y += d * Math.min(1, dt * 1.5); } this.heli.rotation.order = 'YXZ'; this.heli.rotation.x = clamp(sp * 0.004, 0, 0.28);
      this.rotor.rotation.y += dt * 27; this.blink.visible = Math.sin(T * 7) > 0.5;
      if (this.beam.visible) { const v = _a.set(p.x, p.y, p.z).sub(this.hp), L = v.length(); this.beam.position.copy(this.hp); this.beam.scale.set(1, L, 1); this.beam.quaternion.setFromUnitVectors(_d, v.normalize()); this.beam.material.opacity = 0.045 * night; }
    }
    // ---- fireworks over the main straight, confetti on the podium
    if (this.shells > 0) {
      this.shells -= dt; this.wait -= dt;
      if (this.wait <= 0) { this.wait = 0.28 + Math.random() * 0.4; const ax = opt.podium ? 95 + Math.random() * 70 : p.x + (Math.random() - 0.3) * 140, az = opt.podium ? (Math.random() - 0.5) * 110 : p.z + (Math.random() < 0.5 ? -55 : 60); fx.burst(ax, 34 + Math.random() * 26, az, SHELLS[Math.floor(Math.random() * SHELLS.length)], opt.rich ? 95 : 50); }
      if (opt.podium) for (let k = 0; k < 2; k++) fx.confetti(34 + Math.random() * 7, 5.5 + Math.random(), (Math.random() - 0.5) * 9, [[0.05, 0.75, 0.6], [0.9, 0.9, 0.88], [0.9, 0.7, 0.2]]);
    }
    this.cheer = Math.max(opt.podium ? 0.9 : 0, this.cheer - dt * 0.13); U.uCheer.value += (this.cheer - U.uCheer.value) * Math.min(1, dt * 4);
  }
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3(0, -1, 0);
