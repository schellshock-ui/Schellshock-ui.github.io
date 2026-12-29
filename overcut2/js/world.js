// The living circuit: skid marks that stay, fans on the banks, distant woodland, painted mountains and lightning.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, floodify, canvasTexture, rng, clamp, smooth } from './shared.js';
import { HW, heightAt } from './track.js';
import { nearBanking } from './structures.js';

// ---- rubber laid by locked, spinning and sliding tyres. One ring buffer, one draw, marks last the whole race
const NQ = 5200;
export class SkidMarks {
  constructor(scene) {
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(NQ * 12); this.a = new Float32Array(NQ * 8); const idx = new Uint32Array(NQ * 6);
    for (let i = 0; i < NQ; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.a, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, uniforms: { uWet: U.uWet },
      vertexShader: 'attribute vec2 aA; varying vec2 vA; varying float vD; varying vec3 vW; void main(){ vA = aA; vW = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 vA; varying float vD; varying vec3 vW; uniform float uWet; void main(){ float e = 1.0 - smoothstep(0.55, 1.0, abs(vA.y)); float n = fract(sin(dot(floor(vW.xz * 34.0), vec2(12.9, 78.2))) * 43758.5); gl_FragColor = vec4(vec3(0.008), vA.x * e * (0.72 + 0.28 * n) * smoothstep(190.0, 90.0, vD) * (1.0 - 0.75 * uWet)); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh); this.head = 0; this.used = 0; this.last = new Map(); this.t = 0;
  }
  clear() { this.a.fill(0); this.head = 0; this.used = 0; this.last.clear(); this.mesh.geometry.attributes.aA.needsUpdate = true; this.mesh.geometry.setDrawRange(0, 0); }
  _seg(key, x, y, z, psi, w, a) {
    const L = this.last.get(key), nx = Math.cos(psi) * w, nz = -Math.sin(psi) * w, now = { l: [x + nx, y, z + nz], r: [x - nx, y, z - nz], a, x, z };
    if (L && a + L.a > 0.02) { const d = (x - L.x) ** 2 + (z - L.z) ** 2; if (d > 0.04 && d < 90) { const i = this.head; this.head = (i + 1) % NQ; this.used = Math.min(NQ, this.used + 1); this.p.set([...L.l, ...L.r, ...now.l, ...now.r], i * 12); this.a.set([L.a, -1, L.a, 1, a, -1, a, 1], i * 8); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); } }
    if (a > 0.02) this.last.set(key, now); else this.last.delete(key);
  }
  update(dt, cars, wet) {
    if ((this.t += dt) < 0.05) return; this.t = 0; this.lo = 1e9; this.hi = -1;
    for (const c of cars) {
      if (c.removed) continue; const sp = Math.hypot(c.u, c.v), road = c.surface < 2 && !(c.hop > 0.05) && sp > 1.5, dry = 1 - Math.min(1, wet * 1.4), fx = Math.sin(c.psi), fz = Math.cos(c.psi);
      const f = road ? dry * (c.lockF ? 0.7 : 0) : 0, r = road ? dry * Math.max(c.spinR ? 0.6 : 0, clamp((c.slip - 0.27) * 2.8, 0, 0.65), c.retired ? 0.5 : 0, c.throttle > 0.8 && sp < 14 && !c.inPit ? 0.4 : 0) : 0, mud = c.surface >= 2 && sp > 4 ? 0.5 : 0;
      for (const s of [0.78, -0.78]) { const k = c.id * 4 + (s > 0 ? 0 : 1); for (const [q, z, a] of [[0, 1.8, f], [2, -1.8, r]]) { const x = c.x + fx * z + fz * s, zz = c.z + fz * z - fx * s; this._seg(k + q, x, heightAt(x, zz, c.idx) + 0.05, zz, c.psi, q ? 0.19 : 0.15, Math.max(a, mud)); } }
    }
    if (this.hi < 0) return; const g = this.mesh.geometry; g.setDrawRange(0, this.used * 6);
    for (const [n, k] of [['position', 12], ['aA', 8]]) { const at = g.attributes[n], o = at.updateRanges[0], a = o ? Math.min(o.start, this.lo * k) : this.lo * k, b = o ? Math.max(o.start + o.count, (this.hi + 1) * k) : (this.hi + 1) * k; at.clearUpdateRanges(); at.addUpdateRange(a, b - a); at.needsUpdate = true; }
  }
}

// ---- mountains: ridged noise lit from one side, layered into haze. Painted once per circuit
export function mountains(theme) {
  const W = 3072, H = 384, k = H / 256;
  return canvasTexture(W, H, (c) => {
    const img = c.createImageData(W, H), D = img.data, lat = (seed) => { const R = rng(seed), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = R(); return a; }, A = lat(91);
    const n2 = (x, y, px, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (i, j) => A[(((i % px + px) % px) * 131 + j * 977 + s * 57) & 4095]; const a = h(x0, y0), b = h(x0 + 1, y0), d = h(x0, y0 + 1), e = h(x0 + 1, y0 + 1); return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v; };
    const ridge = (x, s, f0) => { let v = 0, a = 0.55, f = f0, w = 1; for (let o = 0; o < 6; o++) { const r = 1 - Math.abs(n2(x * f, o * 3.3, f, s) * 2 - 1), q = r * r; v += q * a * w; w = clamp(q * 1.6, 0.25, 1); a *= 0.5; f *= 2; } return v; };
    theme.hills.forEach(([rgba, base, amp], L) => {
      const m = rgba.match(/[\d.]+/g).map(Number), f0 = theme.desert ? [5, 9, 14][L] : [13, 19, 31][L], soft = theme.desert ? 0.55 : 1, top = new Float32Array(W);
      for (let x = 0; x < W; x++) { const u = x / W, r = ridge(u, L * 7 + 2, f0); top[x] = (base - amp * (theme.desert ? 0.25 + 0.9 * n2(u * f0, 0.5, f0, L) + 0.12 * n2(u * f0 * 6, 2.5, f0 * 6, L) : 0.12 + 1.25 * r * soft)) * k; }
      for (let x = 0; x < W; x++) { const t = top[x], u = x / W; for (let y = Math.max(0, Math.floor(t)); y < H; y++) {
        const dy = (y - t) / k, P = [150, 210, 300][L], e = 0.45, wv = (n2(u * P * 0.5, dy * 0.02, P * 0.5, L + 5) - 0.5) * 1.6, G = (o) => 1 - Math.abs(n2(u * P + wv + o, dy * 0.028, P, L + 11) * 2 - 1) * 0.7 - 0.3 * Math.abs(n2(u * P * 3 + wv * 2 + o * 2, dy * 0.07, P * 3, L + 17) * 2 - 1), g0 = G(0), g1 = G(e), fine = n2(u * P * 9, dy * 0.6, P * 9, L + 23);
        let sh = theme.desert ? 1 + (g0 - g1) * 0.5 + (fine - 0.5) * 0.06 : 1 + (g0 - g1) * 0.95 + (fine - 0.5) * (L === 2 ? 0.55 : 0.16); const snow = theme.alpine && theme.snow !== false && L === 0 ? smooth(34, 6, dy + (g0 - 0.5) * 40) : 0, hz = smooth(0, 110, dy) * 0.42;
        let r = m[0] * sh, g = m[1] * sh, b = m[2] * sh; r += (225 * (0.75 + sh * 0.25) - r) * snow * 0.8; g += (232 * (0.75 + sh * 0.25) - g) * snow * 0.8; b += (240 * (0.8 + sh * 0.2) - b) * snow * 0.8; r += (m[0] * 0.55 + 105 - r) * hz; g += (m[1] * 0.55 + 105 - g) * hz; b += (m[2] * 0.55 + 105 - b) * hz;
        const i = (y * W + x) * 4, cov = y === Math.floor(t) ? 1 - (t - Math.floor(t)) : 1; for (const [q, v] of [[0, r], [1, g], [2, b]]) D[i + q] = D[i + 3] ? D[i + q] + (v - D[i + q]) * cov : v; D[i + 3] = Math.max(D[i + 3], 255 * cov); } }
    });
    c.putImageData(img, 0, 0);
  }, { wrapT: THREE.ClampToEdgeWrapping });
}

// ---- woods beyond the last real trees: cheap crossed cards painted with whole trees
export function woodland(track, group, quality) {
  const R = rng(77), alp = track.theme.alpine, tex = canvasTexture(1024, 256, (c) => {
    c.clearRect(0, 0, 1024, 256); const T = rng(6);
    for (let k = 0; k < 4; k++) { const cx = 128 + k * 256, con = alp ? k > 0 : k === 3; c.fillStyle = '#3c3022'; c.fillRect(cx - 4, 170, 8, 86);
      for (let i = 0; i < (con ? 620 : 520); i++) { let x, y, l; if (con) { const t = Math.sqrt(T()); y = 16 + t * 214; x = cx + (T() - 0.5) * 118 * t * (0.72 + 0.28 * Math.abs(Math.sin(t * 24))); l = 0.55 + 0.5 * (x - cx) / 60 * 0.4 + T() * 0.35 - t * 0.12; } else { const a = T() * 6.283, r = Math.sqrt(T()), lob = 1 + 0.16 * Math.sin(a * 5 + k); x = cx + Math.cos(a) * r * 98 * lob; y = 112 + Math.sin(a) * r * 94 * lob; l = 0.82 - (y - 112) / 260 + (x - cx) / 420 + (T() - 0.5) * 0.4; } c.fillStyle = con ? `rgb(${62 * l | 0},${92 * l | 0},${58 * l | 0})` : `rgb(${(96 + k * 9) * l | 0},${122 * l | 0},${58 * l | 0})`; c.beginPath(); c.ellipse(x, y, con ? 8 : 11, con ? 5 : 8, T() * 3, 0, 7); c.fill(); } }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 });
  const pos = [], uv = [], nor = [], col = [], idx = [], far = (x, z) => { let m = 1e9; for (let i = 0; i < track.n; i += 9) m = Math.min(m, Math.hypot(x - track.px[i], z - track.pz[i])); return m; };
  let n = 0; const dense = track.theme.trees >= 2, max = (quality.tufts ? 1500 : 700) * (dense ? 2 : 1), dMin = dense ? 48 : 170;
  for (let t = 0; t < (dense ? 30000 : 12000) && n < max; t++) {
    const x = -1350 + R() * 2700, z = -900 + R() * 2100, d = far(x, z); if (d < dMin || d > 620 || dense && (z < 80 && z > -62 && Math.abs(x) < 480 || nearBanking(track, x, z))) continue; const patch = Math.sin(x * 0.006 + 2) * Math.sin(z * 0.0075 + 1) + 0.4 * Math.sin(x * 0.017 + z * 0.013); if (patch < (dense ? -0.75 : -0.12) && R() < 0.93) continue; n++;
    const h = 11 + R() * 8, w = h * 0.5, y = heightAt(x, z) - 0.6, a = R() * 3.14, k = Math.floor(R() * 4) / 4, s = 0.7 + R() * 0.5; for (const q of [0, 1.57]) { const cx = Math.cos(a + q) * w, cz = Math.sin(a + q) * w, b = pos.length / 3; pos.push(x - cx, y, z - cz, x + cx, y, z + cz, x + cx, y + h, z + cz, x - cx, y + h, z - cz); uv.push(k, 0, k + 0.25, 0, k + 0.25, 1, k, 1); for (let j = 0; j < 4; j++) { nor.push(0, 1, 0); col.push(s * (0.95 + R() * 0.1), s, s * 0.92); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  const mesh = new THREE.Mesh(g, floodify(m, { constant: 0.04, key: 'wood' })); mesh.matrixAutoUpdate = false; group.add(mesh);
}

// ---- supporters standing on the grass banks behind the barriers, jumping when something happens
export function fans(track, group) {
  const R = rng(58), part = (g, p) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(p), 1)); return g; }, cyl = (r0, r1, h, x, y, z, rz, p) => part(new THREE.CylinderGeometry(r1, r0, h, 5, 1).rotateZ(rz).translate(x, y, z), p);
  const geo = mergeGeometries([cyl(0.09, 0.1, 0.82, 0.09, 0.41, 0, 0, 1), cyl(0.09, 0.1, 0.82, -0.09, 0.41, 0, 0, 1), cyl(0.15, 0.2, 0.6, 0, 1.1, 0, 0, 0), cyl(0.05, 0.05, 0.52, 0.3, 1.52, 0.03, -0.45, 3), cyl(0.05, 0.05, 0.52, -0.3, 1.52, 0.03, 0.45, 3), part(new THREE.SphereGeometry(0.12, 7, 5).translate(0, 1.56, 0.02), 2), part(new THREE.SphereGeometry(0.13, 7, 3, 0, 6.3, 0, 1.4).translate(0, 1.59, 0.0), 4)]);
  const spots = []; for (let t = 0; t < 9000 && spots.length < 460; t++) { const i = Math.floor(R() * track.n), sd = R() < 0.5 ? 1 : -1; if (track.onStraight(i) || Math.abs(track.kappa[i]) < 0.0045 && R() < 0.85) continue; const d = sd * ((sd > 0 ? track.wl[i] : track.wr[i]) + 2.6 + R() * R() * 7), x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d; if (z < 84 && z > -40 && Math.abs(x) < 480 || Math.sin(i * 0.21) < -0.1) continue; let ok = true; for (let q = 0; q < track.n; q += 5) if (Math.hypot(x - track.px[q], z - track.pz[q]) < Math.min(track.wl[q], track.wr[q]) + 1.6) { ok = false; break; } if (ok) spots.push([x, z, Math.atan2(-track.nx[i] * sd, -track.nz[i] * sd)]); }
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }), im = new THREE.InstancedMesh(geo, m, spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTime: U.uTime, uCheer: U.uCheer, uNight: U.uNight }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP; varying float vP; varying float vSeed; uniform float uTime; uniform float uCheer;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = aP; float sd = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5); vSeed = sd; float up = smoothstep(0.75 - uCheer * 0.9, 1.0 - uCheer * 0.9, sd);
      if (aP > 2.5 && aP < 3.5) { float a = (1.0 - up) * 2.5; vec2 q = transformed.xy - vec2(sign(transformed.x) * 0.2, 1.33); float c = cos(a), z = sin(a) * sign(transformed.x); transformed.xy = vec2(sign(transformed.x) * 0.2, 1.33) + vec2(q.x * c + q.y * z, -q.x * z + q.y * c); }
      transformed.y += up * max(0.0, sin(uTime * (5.0 + sd * 4.0) + sd * 50.0)) * 0.16; transformed.x += sin(uTime * 1.4 + sd * 40.0) * 0.02 * transformed.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vP; varying float vSeed; uniform float uNight;').replace('#include <color_fragment>', `vec3 skin = mix(vec3(0.62, 0.36, 0.23), vec3(0.16, 0.07, 0.04), fract(vSeed * 7.3)); vec3 leg = mix(vec3(0.03, 0.05, 0.11), vec3(0.2, 0.17, 0.12), step(0.6, fract(vSeed * 13.1))); vec3 cap = mix(vec3(0.05, 0.03, 0.02), vColor, step(0.55, fract(vSeed * 3.7)));
      diffuseColor.rgb = vP < 0.5 ? vColor : vP < 1.5 ? leg : vP < 3.5 ? skin : cap;`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * 0.5 * uNight;'); };
  const shirts = ['#d32f2f', '#f5f5f5', '#1e88e5', '#fdd835', '#fb8c00', '#2e7d32', '#eeeeee', '#00897b', '#7b1fa2', '#263238']; spots.forEach(([x, z, yaw], i) => { Q.setFromAxisAngle(Y, yaw + (R() - 0.5) * 0.7); M.compose(P.set(x, heightAt(x, z) - 0.02, z), Q, S.setScalar(0.92 + R() * 0.16)); im.setMatrixAt(i, M); im.setColorAt(i, C.set(shirts[Math.floor(R() * shirts.length)])); });
  im.computeBoundingSphere(); im.matrixAutoUpdate = false; group.add(im);
}

// ---- lightning: a branching bolt far away, a double flash, thunder a moment later
export class Storm {
  constructor(scene) { this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 11, 16), transparent: true, opacity: 0, fog: false, side: THREE.DoubleSide, depthWrite: false }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.wait = 4; this.t = 9; this.flash = 0; }
  _bolt() {
    const v = [], seg = (x, y, w, len, dep) => { let a = (Math.random() - 0.5) * 0.4; const end = y - len; while (y > end && y > 0) { const s = 14 + Math.random() * 26, nx = x + Math.sin(a) * s, ny = y - s * 0.9, w2 = Math.max(0.7, w * 0.95); v.push(x - w, y, 0, x + w, y, 0, nx - w2, ny, 0, nx - w2, ny, 0, x + w, y, 0, nx + w2, ny, 0); if (dep < 2 && Math.random() < 0.16) seg(nx, ny, w * 0.5, len * 0.3, dep + 1); x = nx; y = ny; w = w2; a = clamp(a * 0.4 + (Math.random() - 0.5) * 1.5, -1.1, 1.1); } };
    seg(0, 430, 2.6, 430, 0); this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.BufferGeometry(); this.mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  }
  update(dt, on, camera, thunder) {
    this.t += dt; if (on && (this.wait -= dt) <= 0) { this.wait = 6 + Math.random() * 15; this.t = 0; this.near = Math.random(); this._bolt(); const a = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]) + Math.PI + (Math.random() - 0.5) * 2.2, d = 700 + this.near * 900; this.mesh.position.set(camera.position.x + Math.sin(a) * d, 0, camera.position.z + Math.cos(a) * d); this.mesh.rotation.y = a; thunder(0.5 + this.near * 2.2, 1 - this.near * 0.6); }
    const t = this.t, f = t < 0.09 ? 1 : t < 0.15 ? 0.25 : t < 0.24 ? 0.85 : Math.max(0, 0.6 - (t - 0.24) * 2.2); this.flash = f * (1.1 - 0.5 * (this.near || 0)); this.mat.opacity = Math.min(1, f * 1.4); this.mesh.visible = f > 0.01;
  }
}
