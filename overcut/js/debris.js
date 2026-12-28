// Loose bits after a crash: carbon shards and whole wheels that bounce, roll and stay on the track for a while.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './track.js';
import { torso, leg, arm, merge, suitMaterial } from './figures.js';
const N = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();

// a whole front or rear wing, painted parts in the team colour and the rest bare carbon
const paintG = (g, k) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(k); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }, bx = (w, h, d, x, y, z, rx, k) => paintG(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), k);
const wingGeo = (kind) => mergeGeometries(kind === 'fw' ? [bx(1.86, 0.02, 0.3, 0, 0.05, 0.12, 0.05, 0.05), bx(1.8, 0.018, 0.2, 0, 0.1, -0.1, 0.28, 1), bx(1.74, 0.016, 0.17, 0, 0.17, -0.25, 0.5, 1), bx(1.66, 0.014, 0.13, 0, 0.25, -0.36, 0.7, 0.05), bx(0.03, 0.3, 0.62, 0.93, 0.18, -0.06, 0, 1), bx(0.03, 0.3, 0.62, -0.93, 0.18, -0.06, 0, 1), bx(0.26, 0.13, 0.5, 0, 0.2, -0.2, 0.2, 1)]
  : [bx(1.0, 0.03, 0.34, 0, 0.62, 0, 0.12, 0.05), bx(1.0, 0.025, 0.2, 0, 0.72, -0.16, 0.6, 1), bx(0.03, 0.62, 0.5, 0.51, 0.45, -0.05, 0, 1), bx(0.03, 0.62, 0.5, -0.51, 0.45, -0.05, 0, 1), bx(0.96, 0.02, 0.16, 0, 0.2, 0, 0.2, 0.05), bx(0.05, 0.5, 0.18, 0, 0.36, 0.06, 0, 0.05)]);
const halfGeo = (s) => mergeGeometries([bx(0.7, 0.02, 0.28, s * 0.35, 0.05, 0.1, 0.05, 0.05), bx(0.68, 0.018, 0.2, s * 0.35, 0.1, -0.08, 0.3, 1), bx(0.62, 0.016, 0.15, s * 0.34, 0.17, -0.2, 0.55, 1), bx(0.03, 0.28, 0.56, s * 0.7, 0.17, -0.04, 0, 1)]), floorGeo = () => mergeGeometries([bx(0.42, 0.02, 1.5, 0, 0.03, 0, 0, 0.06), bx(0.2, 0.05, 0.6, 0.12, 0.05, 0.3, 0.1, 0.05)]);
export class Debris {
  constructor(scene, wheelGeo, wheelMat) {
    const g = new THREE.BoxGeometry(1, 0.05, 0.55); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.35);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.4 }), N); this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.bits = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 0.2 }));
    this.wheels = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(wheelGeo, wheelMat); m.castShadow = true; m.visible = false; scene.add(m); return { m, life: 0, v: new THREE.Vector3(), roll: 0 }; });
    const wm = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }), GF = wingGeo('fw'), GR = wingGeo('rw');
    this.big = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(GF, wm()); m.castShadow = true; m.visible = false; scene.add(m); return { m, life: 0, v: new THREE.Vector3(), w: 0 }; }); this.G = { fw: GF, rw: GR, fl: halfGeo(1), fr: halfGeo(-1), fp: floorGeo(), wh: wheelGeo }; this.GF = GF; this.GR = GR; this.GW = wheelGeo; this.WM = wheelMat; this.bk = 0;
    // two marshals who fetch the pieces
    const suit = suitMaterial(), u = suit.userData.u; u.uSuit.value.set('#ff6a13'); u.uTrim.value.set('#e8f2a8'); u.uHel.value.set('#f3f4f0'); this.men = [0, 1].map(() => {
      const g = new THREE.Group(), add = (geo, x, y) => { const q = new THREE.Group(); q.position.set(x, y, 0); const m = new THREE.Mesh(geo, suit); m.castShadow = true; q.add(m); g.add(q); return q; }, skin = new THREE.MeshStandardMaterial({ color: 0xc9936f, roughness: 0.6 }), cap = new THREE.MeshStandardMaterial({ color: 0xf3f4f0, roughness: 0.4 });
      add(merge(torso([0, 0.93, 0], [0, 1.4, 0.05], 12)), 0, 0); const h = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10).scale(0.85, 1.1, 1).translate(0, 1.63, 0.04), skin), c = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 8, 0, 6.3, 0, 1.55).translate(0, 1.66, 0.03), cap); g.add(h, c);
      const L = [1, -1].map((s) => add(merge(leg([0, 0, 0], [s * 0.01, -0.42, 0.03], [s * 0.02, -0.92, -0.02])), s * 0.1, 0.92)), A = [1, -1].map((s) => add(merge(arm([0, 0, 0], [s * 0.06, -0.26, 0.02], [s * 0.03, -0.48, 0.14])), s * 0.19, 1.37)); g.visible = false; scene.add(g); return { g, L, A }; });
    this.k = 0; this.wk = 0; this.clear();
  }
  clear() { for (const b of this.bits) b.life = 0; for (const w of this.wheels) { w.life = 0; w.m.visible = false; } for (const b of this.big || []) { b.life = 0; b.m.visible = false; } for (const m of this.men || []) m.g.visible = false; this.dirty = true; }

  _dress(b, kind, team) { b.m.geometry = kind === 'rear' && this.rear ? this.rear.geo : this.G[kind] || this.GF; for (const q of b.ws || []) q.visible = kind === 'rear'; if (kind === 'rear' && this.rear) { if (!b.pm) b.pm = b.m.material; b.m.material = this.rear.mat; this.rear.paint(this.from); if (!b.ws) { b.ws = [0.8, -0.8].map((x) => { const w = new THREE.Mesh(this.GW, this.WM); w.position.set(x, 0.34, 0.1); b.m.add(w); return w; }); } return; } if (!b.pm) b.pm = b.m.material; b.m.material = kind === 'wh' ? this.WM : b.pm; if (kind !== 'wh') b.pm.color.set(team.c1); }
  // live race: draw exactly the pieces race control knows about
  sync(haz, track, teamOf, camera) {
    let men = 0; for (let k = 0; k < this.big.length; k++) {
      const b = this.big[k], h = haz[k]; b.life = 0; if (!h) { b.m.visible = false; continue; } if (b.id !== h.id) { b.id = h.id; this.from = h.own; this._dress(b, h.kind, teamOf(h)); }
      const y = heightAt(h.x, h.z, h.i), wh = h.kind === 'wh', lie = wh ? Math.max(0, 1 - (h.sp || 0) / 4) * 1.4 : 0; b.m.visible = true; b.m.position.set(h.x, y + h.y + (h.held ? 0.95 : wh ? 0.34 - (lie > 1.2 ? 0.13 : 0) : 0.02), h.z);
      if (wh) b.m.rotation.set(h.rest ? 0 : h.roll, h.yaw, h.held ? 0 : lie, 'YZX'); else b.m.rotation.set(h.y > 0.05 ? h.roll * 0.3 : h.kind === 'rw' ? 0.5 : 0, h.yaw, h.y > 0.05 ? h.roll * 0.4 : 0, 'YXZ');
      if (h.man && men < 2) { const q = this.men[men++], m = h.man, i = m.i, x = track.px[i] + track.nx[i] * m.d, z = track.pz[i] + track.nz[i] * m.d; q.g.visible = true; q.g.position.set(x - track.tx[i] * 0.5, heightAt(x, z, i) + 0.03 + Math.abs(Math.sin(m.run * 9)) * 0.05, z - track.tz[i] * 0.5); q.g.rotation.set(m.has ? 0.1 : 0.16, Math.atan2(track.nx[i] * m.dir, track.nz[i] * m.dir), 0, 'YXZ'); const s = Math.sin(m.run * 9); q.L[0].rotation.x = s * 0.85; q.L[1].rotation.x = -s * 0.85; q.A[0].rotation.x = m.has ? -1.15 : -s * 0.9; q.A[1].rotation.x = m.has ? -1.15 : s * 0.9; if (h.held) { b.m.position.x += track.nx[i] * m.dir * 0.45 - track.tx[i] * 0.5; b.m.position.z += track.nz[i] * m.dir * 0.45 - track.tz[i] * 0.5; } }
    }
    for (; men < 2; men++) this.men[men].g.visible = false;
  }
  // replays: a wing that tumbles away by itself
  wing(c, kind, team) { const b = this.big[this.bk = (this.bk + 1) % 10], fx = Math.sin(c.psi), fz = Math.cos(c.psi), s = kind === 'rw' || kind === 'rear' ? -2.2 : kind === 'fp' ? -0.3 : 2.4; b.id = 0; this.from = c.id; this._dress(b, kind, team); b.life = 25; b.i = c.idx; b.m.visible = true; b.m.position.set(c.x + fx * s, c.y + 0.5, c.z + fz * s); b.m.rotation.set(0, c.psi, 0, 'YXZ'); const q = (Math.random() < 0.5 ? 1 : -1) * (2 + Math.random() * 3); b.v.set(fx * c.u * 0.5 + fz * q, 2 + Math.random() * 3, fz * c.u * 0.5 - fx * q); b.w = (Math.random() - 0.5) * 9; }

  shards(c, team, n, lz) {
    const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
    for (let i = 0; i < n; i++) {
      const id = this.k = (this.k + 1) % N, b = this.bits[id], a = Math.random() * 6.28, q = 2 + Math.random() * 6;
      b.i = c.idx; b.life = 25 + Math.random() * 10; b.p.set(c.x + fx * lz + Math.cos(a) * 0.5, c.y + 0.4 + Math.random() * 0.4, c.z + fz * lz + Math.sin(a) * 0.5);
      b.v.set(fx * c.u * 0.55 + Math.cos(a) * q, 1.5 + Math.random() * 4.5, fz * c.u * 0.55 + Math.sin(a) * q); b.w.set((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24);
      b.s = i < 2 ? 0.7 + Math.random() * 0.5 : 0.1 + Math.random() * 0.28; this.mesh.setColorAt(id, C.set(Math.random() < 0.45 ? '#101114' : Math.random() < 0.7 ? team.c1 : team.c3));
    }
    this.mesh.instanceColor.needsUpdate = true; this.dirty = true;
  }
  wheel(c, x, z) {
    const w = this.wheels[this.wk = (this.wk + 1) % 8], fx = Math.sin(c.psi), fz = Math.cos(c.psi);
    w.i = c.idx; w.life = 22; w.m.visible = true; w.m.position.set(c.x + fx * z + fz * x, c.y + 0.45, c.z + fz * z - fx * x); w.yaw = c.psi + (Math.random() - 0.5) * 0.6;
    w.v.set(Math.sin(w.yaw) * (c.u * 0.7 + 5) + fz * Math.sign(x) * 5, 3 + Math.random() * 3.5, Math.cos(w.yaw) * (c.u * 0.7 + 5) - fx * Math.sign(x) * 5);
  }
  update(dt) {
    for (const b of this.big) { if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) { b.m.visible = false; continue; } const p = b.m.position; b.v.y -= 9.81 * dt; p.addScaledVector(b.v, dt); const y = heightAt(p.x, p.z, b.i) + 0.03; b.m.rotation.y += b.w * dt; if (p.y < y) { p.y = y; b.v.y = b.v.y < -1.2 ? -b.v.y * 0.4 : 0; const k = Math.max(0, 1 - dt * 2.2); b.v.x *= k; b.v.z *= k; b.w *= k; b.m.rotation.x *= 0.9; b.m.rotation.z *= 0.9; } else { b.m.rotation.x += b.w * dt * 0.6; b.m.rotation.z += b.w * dt * 0.5; } }
    for (const w of this.wheels) {
      if (w.life <= 0) continue; w.life -= dt; if (w.life <= 0) { w.m.visible = false; continue; }
      const p = w.m.position; w.v.y -= 9.81 * dt; p.addScaledVector(w.v, dt); const y = heightAt(p.x, p.z, w.i) + 0.34;
      if (p.y < y) { p.y = y; w.v.y = w.v.y < -1 ? -w.v.y * 0.5 : 0; const k = 1 - dt * 0.35; w.v.x *= k; w.v.z *= k; }
      const sp = Math.hypot(w.v.x, w.v.z); w.roll += sp / 0.34 * dt; const lie = Math.max(0, 1 - sp / 4) * 1.35; w.m.rotation.set(w.roll, Math.atan2(w.v.x, w.v.z), lie, 'YZX'); if (sp < 0.5) w.v.set(0, w.v.y, 0); p.y -= lie > 0.9 ? 0.12 : 0;
    }
    let any = false;
    for (let i = 0; i < N; i++) {
      const b = this.bits[i]; if (b.life > 0) {
        any = true; b.life -= dt; b.v.y -= 9.81 * dt; b.p.addScaledVector(b.v, dt); const y = heightAt(b.p.x, b.p.z, b.i) + 0.06;
        if (b.p.y < y) { b.p.y = y; const hard = b.v.y < -1.2; b.v.y = hard ? -b.v.y * 0.35 : 0; const k = Math.max(0, 1 - dt * (hard ? 12 : 3.2)); b.v.x *= k; b.v.z *= k; b.w.multiplyScalar(Math.max(0, 1 - dt * 7)); if (!hard) { b.r.x *= 1 - Math.min(1, dt * 8); b.r.z *= 1 - Math.min(1, dt * 8); } }
        b.r.addScaledVector(b.w, dt);
      }
      if (b.life > 0) { Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z)); M.compose(b.p, Q, S.setScalar(b.s)); } else M.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, M);
    }
    if (any || this.dirty) this.mesh.instanceMatrix.needsUpdate = true; this.dirty = any; this.mesh.visible = any;
  }
}
