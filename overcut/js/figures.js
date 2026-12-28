// People: smooth jointed figures used for the pit crews and the drivers. Shapes are lofted from joint to joint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './shared.js';

const A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), R = new THREE.Vector3(), F = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
// parts: 0 suit, 1 black (boots, gloves, tools), 2 helmet shell, 3 metal, 4 visor glass, 5 printed panel, 6 trim stripe
export const tag = (g, p, keepUv = false) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count; if (!keepUv || !g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(p), 1)); return g; };
export const merge = (l) => mergeGeometries(l);
// rings: [x, y, z, halfWidth, halfDepth]; the skin is stretched smoothly over them
export function loft(rings, part, seg = 10) {
  const pos = [], idx = [], n = rings.length;
  for (let i = 0; i < n; i++) {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)], r = rings[i]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    R.set(1, 0, 0).addScaledVector(T, -T.x); if (R.lengthSq() < 0.05) R.set(0, 0, 1).addScaledVector(T, -T.z); R.normalize(); F.crossVectors(R, T);
    for (let k = 0; k < seg; k++) { const t = k / seg * 6.28319, c = Math.cos(t) * r[3], s = Math.sin(t) * (r[4] === undefined ? r[3] : r[4]); pos.push(r[0] + R.x * c + F.x * s, r[1] + R.y * c + F.y * s, r[2] + R.z * c + F.z * s); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  for (const e of [0, n - 1]) { const c = pos.length / 3; pos.push(rings[e][0], rings[e][1], rings[e][2]); for (let k = 0; k < seg; k++) { const a = e * seg + k, b = e * seg + (k + 1) % seg; if (e) idx.push(a, c, b); else idx.push(a, b, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return tag(g, part);
}
export const rod = (a, b, r0, r1, p, s = 7) => { A.set(...a); B.set(...b); const l = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, l, s, 1).translate(0, l / 2, 0); Q.setFromUnitVectors(Y, B.sub(A).normalize()); return tag(g.applyQuaternion(Q).translate(...a), p); };
export const ball = (q, r, p, sx = 1, sy = 1, sz = 1, d = 10) => tag(new THREE.SphereGeometry(r, d, Math.ceil(d * 0.7)).scale(sx, sy, sz).translate(...q), p);
export const box = (w, h, d, x, y, z, p, rx = 0) => tag(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), p);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// a full-face racing helmet: egg shaped, chin bar pushed forward, dark visor set into the shell
export function helmet(cx, cy, cz, k = 1, d = 18) {
  const shape = (r, w0, w1, h0, h1, part) => { const g = new THREE.SphereGeometry(r, d, Math.ceil(d * 0.8), w0, w1, h0, h1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const q = y / r; x *= 0.93 - 0.06 * Math.max(0, -q); z *= 1.02; y *= 1.05; if (z > 0 && q < 0.05) z += 0.017 * Math.min(1, (0.05 - q) * 2.2) * (z / r); if (z < 0) z -= 0.007 * (1 - Math.abs(q)); if (q > 0.55) y -= (q - 0.55) * 0.028; if (q < -0.72) y = r * -0.72 - (y + r * 0.72) * -0.25; p.setXYZ(i, x * k + cx, y * k + cy, z * k + cz); } g.computeVertexNormals(); return tag(g, part); };
  const V = 1.12, H0 = 1.18, H1 = 0.5;
  return [shape(0.135, 0, 6.2832, 0, 3.1416, 2), shape(0.1375, Math.PI / 2 - V, V * 2, H0, H1, 4), shape(0.139, Math.PI / 2 - V - 0.05, V * 2 + 0.1, H0 - 0.055, 0.06, 1), rod([cx - 0.115 * k, cy + 0.02 * k, cz + 0.05 * k], [cx - 0.132 * k, cy + 0.02 * k, cz + 0.05 * k], 0.02 * k, 0.016 * k, 1), rod([cx + 0.115 * k, cy + 0.02 * k, cz + 0.05 * k], [cx + 0.132 * k, cy + 0.02 * k, cz + 0.05 * k], 0.02 * k, 0.016 * k, 1), box(0.05 * k, 0.012 * k, 0.03 * k, cx, cy - 0.07 * k, cz + 0.158 * k, 1), box(0.018 * k, 0.01 * k, 0.14 * k, cx, cy + 0.13 * k, cz - 0.03 * k, 6)];
}
// chest or back print, wrapped round the torso
const print = (c, r, h, dir, sx, tilt) => { const g = new THREE.CylinderGeometry(r, r, h, 8, 1, true, (dir > 0 ? 0 : Math.PI) - 0.72, 1.44).scale(sx, 1, 1).rotateX(tilt).translate(...c); return tag(g, 5, true); };
export function torso(hip, sh, seg = 14) {
  const tilt = Math.atan2(sh[2] - hip[2], sh[1] - hip[1]), at = (t) => mix(hip, sh, t), o = [];
  o.push(loft([[...at(-0.16), 0.13, 0.12], [...at(-0.05), 0.172, 0.135], [...at(0.12), 0.168, 0.13], [...at(0.32), 0.158, 0.122], [...at(0.56), 0.182, 0.136], [...at(0.8), 0.205, 0.142], [...at(0.97), 0.2, 0.125], [...at(1.07), 0.13, 0.095], [...at(1.14), 0.068, 0.068]], 0, seg));
  o.push(loft([[...at(0.17), 0.172, 0.135], [...at(0.2), 0.176, 0.139], [...at(0.26), 0.174, 0.137], [...at(0.28), 0.17, 0.133]], 1, seg));
  o.push(loft([[...at(1.06), 0.075, 0.075], [...at(1.2), 0.062, 0.066], [...at(1.42), 0.066, 0.072]], 1, 9));
  o.push(print(at(0.74), 0.146, 0.085, 1, 1.38, tilt), print(at(0.8), 0.147, 0.11, -1, 1.38, tilt)); return o;
}
export function leg(hip, knee, ankle, s = 9) {
  const out = Math.sign(ankle[0] || hip[0]) || 1, a = [ankle[0], ankle[1] + 0.09, ankle[2]];
  return [loft([[...hip, 0.098, 0.105], [...mix(hip, knee, 0.3), 0.097, 0.103], [...mix(hip, knee, 0.75), 0.077, 0.083], [...knee, 0.07, 0.078], [...mix(knee, a, 0.25), 0.066, 0.075], [...mix(knee, a, 0.6), 0.058, 0.064], [...mix(knee, a, 0.92), 0.052, 0.054], [...a, 0.056, 0.058]], 0, s),
    loft([[a[0], a[1] + 0.03, a[2] - 0.005, 0.047, 0.05], [a[0], a[1] - 0.03, a[2], 0.047, 0.056], [a[0], 0.045, a[2] + 0.03, 0.05, 0.09], [a[0], 0.0, a[2] + 0.045, 0.052, 0.135]], 1, 9), ball([knee[0], knee[1], knee[2] + 0.045], 0.058, 1, 0.95, 1.15, 0.6, 8),
    loft([[mix(hip, knee, 0.25)[0] + out * 0.092, ...mix(hip, knee, 0.25).slice(1), 0.009, 0.022], [mix(hip, knee, 0.8)[0] + out * 0.072, ...mix(hip, knee, 0.8).slice(1), 0.009, 0.02]], 6, 5)];
}
export function hand(h, dir = 1) { return [ball(h, 0.05, 1, 0.82, 0.62, 1.15, 9), ball([h[0] - dir * 0.035, h[1] + 0.012, h[2] + 0.02], 0.02, 1, 1, 1, 1.9, 7), rod([h[0], h[1], h[2] - 0.085], [h[0], h[1], h[2] - 0.03], 0.047, 0.044, 1, 9)]; }
export function arm(s, e, h, seg = 9) { return [loft([[...s, 0.082, 0.085], [...mix(s, e, 0.35), 0.071, 0.074], [...mix(s, e, 0.85), 0.056, 0.058], [...e, 0.053, 0.055], [...mix(e, h, 0.3), 0.052, 0.053], [...mix(e, h, 0.85), 0.04, 0.041]], 0, seg), ball(s, 0.088, 0, 1, 1, 1, 9), loft([[mix(s, e, 0.05)[0] * 1.32, ...mix(s, e, 0.05).slice(1), 0.009, 0.02], [mix(s, e, 0.75)[0] * 1.2, ...mix(s, e, 0.75).slice(1), 0.008, 0.017]], 6, 5), ...hand(h, Math.sign(h[0]) || 1)]; }

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
// cloth with creases, glossy helmet and visor, printed names. Colours are uniforms so every team shares one shader.
export function suitMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.78, clearcoat: 1, clearcoatRoughness: 0.06 }), u = m.userData.u = { uSuit: { value: new THREE.Color() }, uTrim: { value: new THREE.Color(1, 1, 1) }, uHel: { value: new THREE.Color(1, 1, 1) }, uText: { value: blank }, uInk: { value: new THREE.Color(1, 1, 1) }, uFit: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uNight: U.uNight, uRim: U.uRim });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart; varying vec3 vOb; varying vec2 vPu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vOb = position; vPu = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPart; varying vec3 vOb; varying vec2 vPu; uniform vec3 uSuit, uTrim, uHel, uInk, uRim; uniform sampler2D uText; uniform float uNight; float gCloth;
      float fold(vec3 p){ float a = sin(p.y * 74.0 + 2.6 * sin(p.x * 23.0 + p.z * 17.0)) * sin(p.x * 31.0 + p.z * 41.0 + 1.3 * sin(p.y * 19.0)); return a + 0.45 * sin(p.y * 151.0 + 3.0 * sin(p.z * 37.0 - p.x * 29.0)); }`)
      .replace('#include <color_fragment>', `
      #ifdef USE_COLOR
      vec3 su = vColor;
      #else
      vec3 su = uSuit;
      #endif
      gCloth = vPart < 0.5 || vPart > 4.5 ? 1.0 : 0.0;
      vec3 pc = su;
      if (vPart > 5.5) pc = uTrim; else if (vPart > 4.5) pc = mix(su, uInk, texture2D(uText, vec2(vPu.x, 0.734 + vPu.y * 0.266)).r);
      else if (vPart > 3.5) pc = vec3(0.012, 0.013, 0.018); else if (vPart > 2.5) pc = vec3(0.45);
      else if (vPart > 1.5) { float st = smoothstep(0.012, 0.016, abs(abs(vOb.x) - 0.045)); pc = mix(uTrim, uHel, st); }
      else if (vPart > 0.5) pc = vec3(0.022);
      float fd = 1.0 - smoothstep(0.02, 0.09, fwidth(vOb.y) * 6.0); float fo = fold(vOb) * fd;
      diffuseColor.rgb = pc * (1.0 + gCloth * 0.13 * fo);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPart > 3.5 && vPart < 4.5 ? 0.05 : vPart > 1.5 && vPart < 2.5 ? 0.3 : vPart > 2.5 && vPart < 3.5 ? 0.35 : vPart > 0.5 && vPart < 1.5 ? 0.6 : 0.82;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (gCloth > 0.5) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (dFdx(fo) * r1 + dFdy(fo) * r2); normal = normalize(abs(det) * normal - 0.0011 * gr); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vPart > 1.5 && vPart < 2.5 || vPart > 3.5 && vPart < 4.5 ? 1.0 : 0.0;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse += diffuseColor.rgb * 0.55 * uNight;
      reflectedLight.indirectSpecular += uRim * (0.35 + 0.65 * diffuseColor.rgb) * pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.5) * 0.6;`);
  };
  m.customProgramCacheKey = () => 'suit'; return m;
}
