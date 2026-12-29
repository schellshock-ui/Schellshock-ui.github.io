// Car visuals: the supplied model with logos removed, repainted per team by a livery shader.
// Model credit: "Scuderia Ferrari F1 SF23 2023" by Redgrund (sketchfab.com/redgrund), CC BY 4.0, modified.
import * as THREE from 'three';
import { COMPOUNDS } from './config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, SPOT_PARS, RIM_PARS, canvasTexture, farScale } from './shared.js';
import { Driver } from './driver.js';

const WHEELS = ['fl', 'fr', 'rl', 'rr'];

// the packed model: 16-bit positions and UVs, 8-bit normals
const bytes = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
function unpack(p) {
  const g = new THREE.BufferGeometry(), q = (o, C) => { const u = new Uint16Array(bytes(o.d)), f = new Float32Array(u.length); for (let i = 0; i < u.length; i++) f[i] = u[i] / 65535 * o.e[i % C] + o.mn[i % C]; return new THREE.BufferAttribute(f, C); };
  g.setAttribute('position', q(p.pos, 3)); g.setAttribute('uv', q(p.uv, 2)); const n = new Int8Array(bytes(p.nrm)), nf = new Float32Array(n.length); for (let i = 0; i < n.length; i++) nf[i] = n[i] / 127; g.setAttribute('normal', new THREE.BufferAttribute(nf, 3));
  g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(bytes(p.idx)) : new Uint16Array(bytes(p.idx)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

export async function loadCarAssets(base, onProgress) {
  const tl = new THREE.TextureLoader();
  const lods = {};
  const tex = {};
  const jobs = [];
  for (const lod of ['hi', 'mid', 'lo']) {
    jobs.push(fetch(`${base}car_${lod}.json`).then((r) => { if (!r.ok) throw new Error('car model ' + r.status); return r.json(); }).then((o) => {
      const out = { wheels: {}, wheelPos: {} };
      for (const [name, p] of Object.entries(o.parts)) { const g = unpack(p); if (name === 'body') out.body = g; else { const k = name.slice(6); out.wheels[k] = g; out.wheelPos[k] = new THREE.Vector3(...p.at); } }
      lods[lod] = out; onProgress && onProgress();
    }));
  }
  const t = (key, file, srgb) => jobs.push(tl.loadAsync(base + file).then((x) => { x.flipY = false; x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; x.anisotropy = 4; tex[key] = x; onProgress && onProgress(); }));
  t('albedo', 'car_albedo.jpg', true); t('pack', 'car_pack.webp', false); t('normal', 'car_normal.jpg', false);
  await Promise.all(jobs);
  const shadow = canvasTexture(64, 128, (c) => {
    const g = c.createRadialGradient(32, 64, 4, 32, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.translate(32, 64); c.scale(0.5, 1); c.translate(-32, -64); c.fillStyle = g; c.fillRect(-32, 0, 128, 128); c.restore();
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const contact = canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 3, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.45, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  return { lods, tex, shadow, contact };
}

// Lettering for one car, drawn as a white mask: team name, race number, sponsor.
const LETTERING = new Map();
export function letteringTexture(name, number, sponsor) {
  const key = name + number; if (LETTERING.has(key)) return LETTERING.get(key);
  const t = canvasTexture(2048, 1024, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 2048, 1024); c.scale(2, 2); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const fit = (txt, x, y, w, h, font) => { c.font = font.replace('#', h); const m = c.measureText(txt).width; c.save(); c.translate(x, y); c.scale(Math.min(1.25, w / m), 1); c.fillText(txt, 0, 0); c.restore(); };
    fit(name, 512, 68, 980, 118, 'italic 900 #px Archivo,"Arial Black",Arial,sans-serif');
    fit(String(number), 256, 322, 470, 340, 'italic 900 #px Archivo,"Arial Black",Arial,sans-serif');
    const more = ['VOLTIS', 'NOVARA', 'KESTREL', 'PYRE', 'ORBITAL', 'HALCYON', 'MERIDIAN'].filter((x) => x !== sponsor.toUpperCase()), h = name.length + number * 3;
    c.save(); c.beginPath(); c.moveTo(536, 292); c.lineTo(566, 268); c.lineTo(566, 286); c.lineTo(596, 262); c.lineTo(566, 312); c.lineTo(566, 296); c.closePath(); c.fill(); c.restore(); fit(more[h % more.length], 804, 292, 400, 62, '800 #px Archivo,Arial,sans-serif');
    c.beginPath(); c.arc(566, 376, 27, 0, 7); c.arc(566, 376, 15, 0, 7, true); c.fill(); fit(more[(h + 3) % more.length], 804, 380, 400, 62, 'italic 800 #px Archivo,Arial,sans-serif');
    fit(more[(h + 5) % more.length], 768, 466, 470, 62, '700 #px Archivo,Arial,sans-serif');
    fit(sponsor, 768, 192, 480, 92, 'italic 900 #px Archivo,"Arial Black",Arial,sans-serif');
  }, { linear: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
  LETTERING.set(key, t); return t;
}
const CRUMPLE = `{ // crumple zones: front, rear, left, right
  vec4 z = vec4(smoothstep(0.9, 2.9, position.z), smoothstep(-0.9, -2.5, position.z), smoothstep(0.15, 0.85, position.x), smoothstep(-0.15, -0.85, position.x)) * uCrush;
  float k = max(max(z.x, z.y), max(z.z, z.w)); vec3 q = position * 9.0;
  transformed += (vec3(sin(q.y * 1.7 + q.z * 2.3), sin(q.z * 2.9 + q.x * 1.3), sin(q.x * 2.1 + q.y * 2.7)) * 0.07 + vec3(sin(q.z * 5.1), sin(q.x * 6.3), sin(q.y * 5.7)) * 0.03) * k;
  transformed.z += -z.x * 0.30 + z.y * 0.20; transformed.x += -z.z * 0.15 + z.w * 0.15; }`;
const DRS = `{ // DRS: the upper flap of the rear wing hinges open about its trailing edge
  float fl = step(0.796, position.y) * step(position.y, 0.94) * step(-2.475, position.z) * step(position.z, -2.295) * step(abs(position.x), 0.645) * step(0.008, abs(position.x)) * uDrs;
  if (fl > 0.0) { vec2 q = position.yz - vec2(0.913, -2.432); float a = 0.82 * fl, cs = cos(a), sn = sin(a); transformed.yz = vec2(0.913, -2.432) + vec2(q.x * cs + q.y * sn, -q.x * sn + q.y * cs); } }`;
const CKV = `if (uCk > 0.5 && position.z > -0.05 && position.z < 1.02 && abs(position.x) < 0.46) { float t = mix(0.800, 0.735, smoothstep(0.15, 0.33, position.z)), s = smoothstep(t, t + 0.02, position.y) * smoothstep(-0.02, 0.34, position.z); transformed.y += (0.112 - max(0.0, position.y - t - 0.02) * 0.36) * s; }`;      // sitting in the car: the halo is raised so you can see the road
const FINISH = { Metallic: [0.72, 0.30, 1], Gloss: [0.08, 0.28, 1], Matte: [0.25, 0.62, 0], Chrome: [1, 0.09, 1] };
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
export function applyLivery(m, team, number, sponsor) {
  const u = m.userData.livery, name = (team.mark || team.name.split(' ')[0]).toUpperCase();
  u.uC1.value.set(team.c1); u.uC2.value.set(team.c2); u.uC3.value.set(team.c3); u.uPattern.value = team.pattern;
  u.uInk1.value.set(lum(u.uC1.value) > 0.32 ? '#0b0c10' : '#ffffff'); u.uInk3.value.set(lum(u.uC3.value) > 0.3 ? '#0b0c10' : '#ffffff');
  u.uFin.value.fromArray(FINISH[team.finish] || FINISH.Metallic);
  u.uText.value = letteringTexture(name, number, sponsor);
}

// One paint material per car. Colours and pattern are uniforms; the shader is shared.
export function makeLiveryMaterial(assets, team) {
  const m = new THREE.MeshPhysicalMaterial({
    map: assets.tex.albedo, roughnessMap: assets.tex.pack, metalnessMap: assets.tex.pack, normalMap: assets.tex.normal, normalScale: new THREE.Vector2(0.8, -0.8),
    roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.0,
  });
  const u = {
    uC1: { value: new THREE.Color(team.c1) }, uC2: { value: new THREE.Color(team.c2) }, uC3: { value: new THREE.Color(team.c3) },
    uPattern: { value: team.pattern }, uText: { value: null }, uInk1: { value: new THREE.Color(1, 1, 1) }, uInk3: { value: new THREE.Color(1, 1, 1) },
    uFin: { value: new THREE.Vector3(0.72, 0.30, 1) }, uCrush: { value: new THREE.Vector4() }, uBrk: { value: new THREE.Vector4() }, uSplit: { value: 0 }, uDrs: { value: 0 }, uFar: { value: 0 }, uDirt: { value: 0 }, uCk: { value: 0 },
  };
  m.userData.livery = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uSpotPos: U.uSpotPos, uNight: U.uNight, uFloodCol: U.uFloodCol, uTrk: U.uTrk, uRim: U.uRim });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vON; varying vec3 vWp; varying vec3 vFw; varying float vGy; uniform vec4 uCrush; uniform float uDrs, uCk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vON = normal; vWp = (modelMatrix * vec4(position, 1.0)).xyz; vFw = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz); vGy = modelMatrix[3].y;\n' + DRS + CRUMPLE + CKV);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vObj; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform float uPattern; uniform vec3 uFin; uniform vec4 uCrush; uniform float uFar, uCk; uniform vec4 uBrk; uniform float uSplit; float gPaint; float gInk;
        varying vec3 vWp; varying vec3 vFw; varying float vGy; uniform float uTrk;
        // what the bodywork sees beside the track: barriers, boards, fence, stands and trees sliding past
        vec4 trackside(vec3 R) {
          vec3 sd = vec3(vFw.z, 0.0, -vFw.x); float s = dot(R, sd), t = 10.5 / max(abs(s), 0.03), h = vWp.y - vGy + R.y * t; if (h < 0.0 || t > 130.0) return vec4(0.0);
          float a = dot(vWp, vFw) + dot(R, vFw) * t + (s > 0.0 ? 0.0 : 137.0), c = floor(a / 17.0), r1 = fract(sin(c * 12.99) * 43758.5), r2 = fract(sin(c * 78.23) * 24634.6);
          float px = clamp(t * 0.02, 0.03, 0.5); vec3 col = vec3(0.42) * (0.7 + 0.5 * smoothstep(0.0, px, abs(fract(h * 2.2) - 0.5))); float m = 1.0 - smoothstep(1.05, 1.05 + px, h);
          vec3 bc = r1 < 0.25 ? vec3(0.75, 0.03, 0.02) : r1 < 0.45 ? vec3(0.8, 0.55, 0.0) : r1 < 0.65 ? vec3(0.02, 0.06, 0.25) : r1 < 0.8 ? vec3(0.8) : vec3(0.0, 0.25, 0.16); float bd = step(0.25, r2) * smoothstep(1.05, 1.05 + px, h) * (1.0 - smoothstep(2.15, 2.15 + px, h)) * smoothstep(0.0, 0.03, fract(a / 17.0)) * smoothstep(1.0, 0.97, fract(a / 17.0));
          float top = 5.0 + 3.5 * sin(a * 0.11) + 2.0 * sin(a * 0.37); float tr = smoothstep(1.6, 2.2, h) * (1.0 - smoothstep(top, top + 1.5 + px, h)); vec3 tc = mix(vec3(0.035, 0.05, 0.022), vec3(0.16, 0.14, 0.13), step(0.62, fract(sin(floor(a / 90.0) * 5.1) * 917.0)));
          vec3 o = tc * tr; float k = tr; o = mix(o, bc, bd); k = max(k, bd); o = mix(o, col, m); k = max(k, m); return vec4(o, k * smoothstep(130.0, 60.0, t));
        }
        varying vec3 vON; uniform sampler2D uText; uniform vec3 uInk1; uniform vec3 uInk3;
        float word(vec2 p){ return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? 0.0 : texture2D(uText, vec2(p.x, 0.734 + p.y * 0.266)).r; }
        float numb(vec2 p){ return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? 0.0 : texture2D(uText, vec2(p.x * 0.5, p.y * 0.734)).r; }
        float spon(vec2 p){ return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? 0.0 : texture2D(uText, vec2(0.5 + p.x * 0.5, 0.52 + p.y * 0.21)).r; }
        float deco(vec2 p, float r){ return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? 0.0 : texture2D(uText, vec2(0.5 + p.x * 0.5, (r + p.y) * 0.168)).r; }
        uniform float uDirt; float gCar; float gIn;
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
        float h31(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        ${SPOT_PARS}
        ${RIM_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uCk > 1.5 && abs(vObj.x) < 0.075 && vObj.z > 0.74 && vObj.z < 1.10 && vObj.y > 0.692 && vObj.y < 0.815) discard; if (uCk > 0.5 && abs(vObj.x) > 0.283 && abs(vObj.x) < 0.318 && vObj.z > 0.37 && vObj.z < 0.51 && vObj.y > 0.822) discard;
        if (uBrk.x > 0.5 && vObj.z > 2.26 + 0.05 * sin(vObj.x * 31.0)) discard;                    // front wing and nose torn off
        if (uBrk.z > 0.5 && vObj.z > 1.95 && vObj.x > 0.2 + 0.03 * sin(vObj.z * 47.0)) discard;       // one half of the front wing
        if (uBrk.w > 0.5 && vObj.z > 1.95 && vObj.x < -0.2 + 0.03 * sin(vObj.z * 43.0)) discard;
        if (uBrk.y > 0.2 && uBrk.y < 0.6 && vObj.z < -2.02 && vObj.y > 0.58 && vObj.x > 0.44 + 0.02 * sin(vObj.y * 60.0)) discard;      // a rear endplate
        if (uSplit > 0.5 && vObj.z < -0.98 + 0.07 * sin(vObj.x * 23.0 + vObj.y * 31.0)) discard;       // broken in two behind the driver
        if (uSplit < -0.5 && vObj.z > 0.92 + 0.07 * sin(vObj.x * 23.0 + vObj.y * 31.0)) discard;
        if (uBrk.y > 0.6 && vObj.z < -2.02 && vObj.y > 0.58) discard;                               // rear wing gone
        gPaint = texture2D(roughnessMap, vRoughnessMapUv).r;
        float f;
        if (uPattern < 0.5) f = smoothstep(0.1, -1.7, vObj.z);                                   // colour fades toward the tail
        else if (uPattern < 1.5) f = smoothstep(0.50, 0.38, vObj.y + vObj.z * 0.03);            // two-tone: dark lower body
        else if (uPattern < 2.5) f = smoothstep(-0.12, 0.12, sin((vObj.z * 0.9 + vObj.y * 2.4) * 2.1)); // bold diagonal bands
        else f = smoothstep(1.35, 1.75, vObj.z) * 0.0 + smoothstep(-1.2, -2.3, vObj.z);            // darker tail
        vec3 liv = mix(uC1, uC2, clamp(f, 0.0, 1.0));
        float acc = step(0.66, abs(vObj.x)) * step(1.75, abs(vObj.z + 0.25));                      // wing endplates
        acc = max(acc, smoothstep(0.86, 0.9, vObj.y));                                             // airbox top
        acc = max(acc, step(2.45, vObj.z) * step(abs(vObj.x), 0.2));                               // nose tip
        liv = mix(liv, uC3, acc);
        { float py = vObj.y + vObj.z * 0.03 - 0.405, w = fwidth(py) + 0.0006, pin = (1.0 - smoothstep(0.0055, 0.0055 + w, abs(py))) * step(abs(vObj.z + 0.4), 1.25) * step(0.3, abs(vON.x)); liv = mix(liv, uC3, pin); }        // pinstripe along the sidepod
        // lettering is projected onto the bodywork from the side, the top and behind
        float sd = sign(vObj.x), ax = abs(vON.x); gInk = 0.0;
        if (ax > 0.35) {
          gInk = max(gInk, word(vec2(0.5 - sd * (vObj.z + 0.42) / 1.12, (vObj.y - 0.538) / 0.148)));
          gInk = max(gInk, numb(vec2(0.5 - sd * (vObj.z + 0.60) / 0.26, (vObj.y - 0.685) / 0.145)));
          gInk = max(gInk, spon(vec2(0.5 - sd * (vObj.z - 1.55) / 0.7, (vObj.y - 0.40) / 0.11)));
          gInk = max(gInk, deco(vec2(0.5 - sd * (vObj.z + 1.24) / 0.40, (vObj.y - 0.575) / 0.062), 2.0) * step(0.62, ax));
          if (abs(vObj.x) > 0.6 && vObj.z < -2.0) gInk = max(gInk, deco(vec2(0.5 - sd * (vObj.z + 2.33) / 0.40, (vObj.y - 0.66) / 0.075), 1.0));
          gInk = max(gInk, deco(vec2(0.5 - sd * (vObj.z - 0.36) / 0.30, (vObj.y - 0.592) / 0.045), 0.0) * step(0.62, ax));
        }
        if (vON.y > 0.45) gInk = max(gInk, step(1.0, vObj.z) * numb(vec2(0.5 + vObj.x / 0.30, (2.17 - vObj.z) / 0.42)));
        vec3 ink = mix(uInk1, uInk3, acc);
        float wing = step(vObj.z, -2.12) * step(abs(vObj.x), 0.62) * step(0.62, vObj.y);              // rear wing: paint it and sign it
        gPaint = max(gPaint, wing); liv = mix(liv, uC1, wing); 
        if (wing > 0.5) { gInk = word(vec2(0.5 + (vON.z > 0.0 ? 1.0 : -1.0) * vObj.x / 1.0, (vObj.y - 0.79) / 0.15)); ink = uInk1; }
        liv = mix(liv, ink, gInk);
        diffuseColor.rgb = mix(diffuseColor.rgb * 1.5, liv, gPaint);
        // scrapes: bare carbon shows through where the body was hit
        float hurt = max(max(smoothstep(0.6, 2.4, vObj.z) * uCrush.x, smoothstep(-0.6, -2.2, vObj.z) * uCrush.y), max(smoothstep(0.1, 0.7, vObj.x) * uCrush.z, smoothstep(-0.1, -0.7, vObj.x) * uCrush.w));
        float scr = smoothstep(1.0 - hurt * 0.75, 1.02, 0.5 + 0.5 * sin(vObj.y * 47.0 + sin(vObj.z * 13.0) * 2.0) * sin(vObj.z * 5.0 + vObj.x * 9.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018), scr); gPaint *= 1.0 - scr;
        // carbon fibre: a 2x2 twill, every tow leaning a different way so the weave shimmers
        { vec2 w = (abs(vON.y) > 0.6 ? vObj.xz : abs(vON.x) > 0.6 ? vObj.zy : vObj.xy) * 260.0; vec2 fw = fwidth(w); float fd = 1.0 - smoothstep(0.35, 0.9, max(fw.x, fw.y)); float tw = step(0.5, fract((floor(w.x) + floor(w.y)) * 0.25)); vec2 e = abs(fract(w) - 0.5); float edge = 1.0 - 0.35 * smoothstep(0.36, 0.5, tw > 0.5 ? e.x : e.y); gCar = (tw * 2.0 - 1.0) * (1.0 - gPaint) * fd; diffuseColor.rgb *= mix(1.0, (0.62 + 0.75 * tw) * edge, (1.0 - gPaint) * fd); }
        // road grime: builds up low on the car and behind the wheels, streaked back by the air
        if (uDirt > 0.01) { float n = vn(vec2(vObj.z * 3.0, vObj.y * 26.0 + vObj.x * 9.0)) * 0.6 + vn(vec2(vObj.z * 17.0, vObj.y * 60.0 + vObj.x * 31.0)) * 0.4; float low = smoothstep(0.74, 0.2, vObj.y), wk = exp(-pow((vObj.z - 1.1) * 1.5, 2.0)) + exp(-pow((vObj.z + 2.35) * 1.9, 2.0)); float d = clamp(uDirt * (low * 1.15 + wk * 0.6 * smoothstep(0.9, 0.35, vObj.y) + 0.12) * smoothstep(0.1, 0.62, n + uDirt * 0.3), 0.0, 0.88); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.07, 0.055), d); gPaint *= 1.0 - d * 0.85; }
        gIn = 0.0; if (uCk > 0.5) { float ax2 = abs(vObj.x); gIn = max(step(ax2, 0.1745) * step(-0.02, vObj.z) * step(vObj.z, 0.875) * step(vObj.y, 0.80), step(ax2, 0.355) * step(-0.10, vObj.z) * step(vObj.z, 0.335 - max(0.0, ax2 - 0.30) * 1.5) * step(0.705, vObj.y) * step(vObj.y, 0.83)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.032, 0.035), gIn); gPaint *= 1.0 - gIn; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(clamp(roughnessFactor, 0.38, 0.9), uFin.y + 0.2 * gInk, gPaint); roughnessFactor = mix(roughnessFactor, 0.93, gIn);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor * 0.3, uFin.x * (1.0 - gInk), gPaint);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat *= (0.12 + 0.88 * gPaint) * uFin.z;
        // metal flake: millions of tiny mirrors under the lacquer that catch the light as the car moves
        float flakeFade = (uFin.x > 0.5 && uFin.x < 0.9 ? 1.0 : 0.0) * gPaint * (1.0 - gInk) * smoothstep(7.0, 3.0, length(vViewPosition)) * smoothstep(1.6, 3.0, length(vViewPosition)) * 0.45;
        vec3 fc3 = floor(vObj * 1150.0); vec3 fl = vec3(h31(fc3), h31(fc3 + 19.0), h31(fc3 + 47.0)) - 0.5;
        normal = normalize(normal + fl * 0.085 * flakeFade);
        normal = normalize(normal + normalize(cross(normal, vec3(0.31, 0.9, 0.2))) * gCar * 0.16);
        material.specularColor *= 1.0 + flakeFade * step(0.86, h31(fc3 + 7.0)) * 1.3;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
        { vec4 ts = trackside(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix)); vec3 tl = ts.rgb * uTrk; radiance = mix(radiance, tl, ts.a * (0.35 + 0.5 * gPaint)); 
          #ifdef USE_CLEARCOAT
          clearcoatRadiance = mix(clearcoatRadiance, tl, ts.a);
          #endif
        }
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.9 + 0.05) * uFar;      // distant cars keep their team color
        reflectedLight.indirectSpecular += rimLight(geometryNormal, geometryViewDir, 5.0) * mix(0.35, 0.5, gPaint) * mix(vec3(1.0), diffuseColor.rgb * 1.6 + 0.1, gPaint);
        reflectedLight.directSpecular += spotSpecular(geometryNormal, geometryViewDir, geometryPosition, 420.0, 5.0 * (0.2 + 0.8 * gPaint));
        reflectedLight.directSpecular += spotSpecular(geometryNormal, geometryViewDir, geometryPosition, 40.0, 0.25 + 1.1 * gPaint) * mix(vec3(1.0), diffuseColor.rgb * 2.0, gPaint);
        reflectedLight.directDiffuse += diffuseColor.rgb * spotDiffuse(geometryNormal, geometryPosition) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'livery';
  return m;
}

// Tyres: the tread scrubs, grains and picks up rubber as it wears, and dries to grey dust off the road.
export function makeWheelMaterial(assets) {
  const m = new THREE.MeshStandardMaterial({ map: assets.tex.albedo, normalMap: assets.tex.normal, normalScale: new THREE.Vector2(1, -1), roughness: 0.82, metalness: 0.05, color: 0xffffff });
  m.color.setScalar(1.7); const u = m.userData.tyre = { uWear: { value: 0 }, uDust: { value: 0 }, uRoll: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSpotPos: U.uSpotPos, uNight: U.uNight, uFloodCol: U.uFloodCol, uRim: U.uRim }, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTy = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTy; uniform float uWear, uDust, uRoll;\nfloat tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }\n' + SPOT_PARS + RIM_PARS)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float rr = length(vTy.yz), tread = smoothstep(0.327, 0.336, rr); diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.017));
        float grain = 0.0;
        if (tread > 0.0) { float a = atan(vTy.y, vTy.z); vec2 q = vec2(vTy.x * 62.0, a * mix(9.0, 1.2, uRoll)); grain = tn(q) * 0.6 + tn(vec2(vTy.x * 170.0, a * mix(26.0, 2.0, uRoll))) * 0.4;
          float band = smoothstep(0.16, 0.03, abs(vTy.x)); vec3 used = mix(vec3(0.034, 0.033, 0.032), vec3(0.062, 0.06, 0.058), grain * (0.35 + 0.65 * band)); diffuseColor.rgb = mix(diffuseColor.rgb, used, tread * (0.3 + 0.7 * smoothstep(0.0, 0.45, uWear)));
          float blob = smoothstep(0.6, 0.95, tn(vec2(vTy.x * 95.0 + 9.0, a * mix(34.0, 3.0, uRoll)))) * 0.7; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), tread * blob * smoothstep(0.3, 0.9, uWear)); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.13), uDust * (0.25 + 0.5 * tn(vTy.zy * 40.0)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(0.62, 0.9, grain), tread);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular += rimLight(geometryNormal, geometryViewDir, 4.0) * 0.2;
        reflectedLight.directDiffuse += diffuseColor.rgb * spotDiffuse(geometryNormal, geometryPosition) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'tyre'; return m;
}

// distant cars use clean round wheels (the simplified model's wheels had collapsed into lumps)
const LO_WHEEL = new THREE.CylinderGeometry(0.345, 0.345, 0.38, 18).rotateZ(Math.PI / 2);
let LO4 = null; const CAST = {};
// body and four wheels as one plain shape, so a car's shadow costs a single draw
const castGeometry = (L) => { const only = (g) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setIndex(g.index); return o; }, b = only(L.body), ws = WHEELS.map((w) => { const g = only(LO_WHEEL.clone()); g.translate(L.wheelPos[w].x, L.wheelPos[w].y, L.wheelPos[w].z); return g; }); return mergeGeometries([b, ...ws].map((g) => (g.index ? g.toNonIndexed() : g))); };
const LO_MAT = new THREE.MeshLambertMaterial({ color: 0x141416 });

// tyre sidewall: a shallow dished ring that carries the lettering, one per side so the text never mirrors
const sidewall = (side) => { const g = new THREE.RingGeometry(0.236, 0.334, 56, 5), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); uv.setXY(i, 0.5 + x / 0.69, 0.5 + y / 0.69); p.setZ(i, -Math.pow(Math.abs(r - 0.284) * 9.5, 2) * 0.085); } g.computeVertexNormals(); return g.rotateY(side * Math.PI / 2); };
const WALL = { 1: sidewall(1), '-1': sidewall(-1) };
// the rim: machined edge, twin spokes and wheel nut on a disc over the hub, with the brake heat showing between the spokes
const rimDisc = (side) => { const g = new THREE.CircleGeometry(0.233, 40).rotateY(side * Math.PI / 2); return g; };
const RIM = { 1: rimDisc(1), '-1': rimDisc(-1) };
let RIMT = null;
function rimTextures() {
  if (RIMT) return RIMT; const N = 512, C = N / 2, R = (r) => r / 0.233 * C;
  const spokes = (c, w0, w1, fill) => { for (let k = 0; k < 10; k++) for (const s of [-1, 1]) { c.save(); c.rotate(k / 10 * 6.28319 + s * 0.085); c.beginPath(); c.moveTo(-w0, -R(0.05)); c.lineTo(-w1, -R(0.215)); c.lineTo(w1, -R(0.215)); c.lineTo(w0, -R(0.05)); c.closePath(); c.fillStyle = fill(c); c.fill(); c.restore(); } };
  const map = canvasTexture(N, N, (c) => { c.translate(C, C); c.fillStyle = '#060607'; c.beginPath(); c.arc(0, 0, C, 0, 7); c.fill();
    c.strokeStyle = '#1b1c1f'; for (let r = 0.07; r < 0.2; r += 0.011) { c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R(r), 0, 7); c.stroke(); }
    spokes(c, 13, 9, (x) => { const g = x.createLinearGradient(-13, 0, 13, 0); g.addColorStop(0, '#17181b'); g.addColorStop(0.35, '#7d8288'); g.addColorStop(0.6, '#34373b'); g.addColorStop(1, '#0e0f11'); return g; });
    c.lineWidth = R(0.016); c.strokeStyle = '#2a2c30'; c.beginPath(); c.arc(0, 0, R(0.219), 0, 7); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#a9aeb4'; c.beginPath(); c.arc(0, 0, R(0.2275), 0, 7); c.stroke(); c.strokeStyle = '#5c6066'; c.beginPath(); c.arc(0, 0, R(0.211), 0, 7); c.stroke();
    c.fillStyle = '#24262a'; c.beginPath(); c.arc(0, 0, R(0.056), 0, 7); c.fill(); c.fillStyle = '#c8322a'; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(Math.cos(k * 1.0472) * R(0.034), Math.sin(k * 1.0472) * R(0.034)); c.closePath(); c.fill(); c.fillStyle = '#0a0a0b'; c.beginPath(); c.arc(0, 0, R(0.017), 0, 7); c.fill(); }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
  const heat = canvasTexture(N, N, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, N, N); c.translate(C, C); const g = c.createRadialGradient(0, 0, R(0.055), 0, 0, R(0.212)); g.addColorStop(0, '#2a2a2a'); g.addColorStop(0.35, '#d0d0d0'); g.addColorStop(0.62, '#ffffff'); g.addColorStop(0.85, '#8a8a8a'); g.addColorStop(1, '#181818'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R(0.212), 0, 7); c.arc(0, 0, R(0.056), 0, 7, true); c.fill(); c.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 90; k++) { const a = k * 2.4, r = R(0.08 + (k % 9) * 0.013); c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 3.4, 0, 7); c.fill(); } spokes(c, 13, 9, () => '#0d0d0d'); }, { linear: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
  return (RIMT = { map, heat });
}
function rimMaterial(smear) {
  const t = rimTextures(), m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.heat, emissive: 0x000000, roughness: 0.38, metalness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSmear: smear, uRim: U.uRim, uNight: U.uNight });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSmear, uNight;\n' + RIM_PARS + '\nvec4 sm(sampler2D t, vec2 uv){ if (uSmear < 0.02) return texture2D(t, uv); vec2 q = uv - 0.5; vec4 o = vec4(0.0); for (int i = 0; i < 10; i++) { float a = (float(i) - 4.5) * 0.1 * min(uSmear, 0.63); o += texture2D(t, 0.5 + mat2(cos(a), sin(a), -sin(a), cos(a)) * q); } return o * 0.1; }')
      .replace('#include <map_fragment>', 'diffuseColor *= sm(map, vMapUv);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= sm(emissiveMap, vEmissiveMapUv).r;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular += rimLight(normal, geometryViewDir, 2.0) * 0.4; reflectedLight.directDiffuse += diffuseColor.rgb * uNight * 0.5;');
  };
  m.customProgramCacheKey = () => 'rim'; return m;
}
let WALLTEX = null;
function wallTexture() {
  if (WALLTEX) return WALLTEX; const N = 1024, R = (r) => r / 0.69 * N;
  WALLTEX = canvasTexture(N, N, (c) => {
    c.clearRect(0, 0, N, N); c.translate(N / 2, N / 2); c.fillStyle = c.strokeStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const arc = (t, mid, r, font, sp) => { c.font = font; const w = [...t].map((q) => c.measureText(q).width + sp), sum = w.reduce((a, b) => a + b, 0); let a = mid - sum / 2 / r; [...t].forEach((q, i) => { a += w[i] / 2 / r; c.save(); c.rotate(a); c.translate(0, -r); c.fillText(q, 0, 0); c.restore(); a += w[i] / 2 / r; }); };
    for (const m of [0, Math.PI]) { arc('VELOCRA', m, R(0.287), '900 66px Archivo,"Arial Black",Arial', 7); c.lineWidth = R(0.017); for (const s of [-1, 1]) { c.beginPath(); c.arc(0, 0, R(0.287), m - Math.PI / 2 + s * 0.62, m - Math.PI / 2 + s * 1.12, s < 0); c.stroke(); } }
    c.globalAlpha = 0.5; for (const m of [Math.PI / 2, -Math.PI / 2]) arc('RACING 305/720 R18', m, R(0.318), '700 20px Arial', 3); c.globalAlpha = 0.22; c.lineWidth = 2; for (const r of [0.246, 0.254, 0.326]) { c.beginPath(); c.arc(0, 0, R(r), 0, 7); c.stroke(); }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
  return WALLTEX;
}
// the lettering smears into a coloured band as the wheel spins up
function wallMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffd60a, map: wallTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), u = m.userData.smear = { value: 0 };
  m.onBeforeCompile = (s) => { s.uniforms.uSmear = u; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSmear;').replace('#include <map_fragment>', 'vec4 tx = vec4(0.0); if (uSmear < 0.02) tx = texture2D(map, vMapUv); else { vec2 q = vMapUv - 0.5; for (int i = 0; i < 10; i++) { float a = (float(i) - 4.5) * 0.1 * uSmear; tx += texture2D(map, 0.5 + mat2(cos(a), sin(a), -sin(a), cos(a)) * q); } tx *= 0.1; }\ndiffuseColor *= vec4(1.0, 1.0, 1.0, tx.a);'); };
  return m;
}
const LOOSE = {};
const SHADOW = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export class CarVisual {
  constructor(assets, bodyMat, wheelMat, scene) {
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.lods = [];
    this.ringMat = wallMaterial();                                                                       // sidewall lettering in the compound's colour
    this.rimMat = rimMaterial(this.ringMat.userData.smear); this.tyreMat = makeWheelMaterial(assets); this.heat = 0; this.dirt = 0; this.spin0 = 0;
    for (const key of ['hi', 'mid', 'lo']) {
      const L = assets.lods[key], g = new THREE.Group();
      const body = new THREE.Mesh(L.body, bodyMat); g.add(body); const lo = key === 'lo';
      // the full model is never drawn twice: a light stand-in casts the shadow
      if (!lo) { const src = key === 'hi' ? 'mid' : 'lo', sh = new THREE.Mesh(CAST[src] || (CAST[src] = castGeometry(assets.lods[src])), SHADOW); sh.castShadow = true; body.add(sh); }
      const wheels = [];
      if (lo) g.add(new THREE.Mesh(LO4 || (LO4 = mergeGeometries(WHEELS.map((w) => LO_WHEEL.clone().translate(L.wheelPos[w].x, L.wheelPos[w].y, L.wheelPos[w].z)))), LO_MAT));      // far away: one mesh for all four
      else for (const w of WHEELS) {
        const pivot = new THREE.Group(), side = L.wheelPos[w].x > 0 ? 1 : -1; pivot.position.copy(L.wheelPos[w]);
        const mesh = new THREE.Mesh(L.wheels[w], this.tyreMat); pivot.add(mesh); g.add(pivot);
        const ring = new THREE.Mesh(WALL[side], this.ringMat); ring.position.x = side * (w[0] === 'f' ? 0.1665 : 0.1945); mesh.add(ring);
        const rim = new THREE.Mesh(RIM[side], this.rimMat); rim.position.x = side * (w[0] === 'f' ? 0.1745 : 0.2025); mesh.add(rim);
        wheels.push({ pivot, mesh, front: w[0] === 'f' });
      }
      if (!lo) { const d = new Driver(key === 'hi'); body.add(d.root); (this.drivers = this.drivers || []).push(d); }
      g.visible = false; this.root.add(g); this.lods.push({ group: g, wheels });
    }
    this.level = -1;
    // rear light (glows under braking and at night)
    this.lightMat = new THREE.MeshBasicMaterial({ color: 0x300000 });
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.05), this.lightMat); rl.position.set(0, 0.36, -2.62); this.root.add(rl);
    // soft contact shadow
    const sm = new THREE.MeshBasicMaterial({ map: assets.shadow, transparent: true, depthWrite: false, opacity: 0.6, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 7.2).rotateX(-Math.PI / 2), sm); this.blob.position.y = 0.05; this.blob.renderOrder = 3;
    this.root.add(this.blob);
    // dark contact patch under each tyre: this is what makes the car look planted
    const cm = new THREE.MeshBasicMaterial({ map: assets.contact, transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -14 });
    const patches = WHEELS.map((w) => { const p = assets.lods.hi.wheelPos[w]; return new THREE.PlaneGeometry(0.62, 0.8).rotateX(-Math.PI / 2).translate(p.x, 0, p.z); });
    this.contact = new THREE.Mesh(mergeGeometries(patches), cm); this.contact.position.y = 0.022; this.contact.renderOrder = 4; this.root.add(this.contact);
    scene.add(this.root);
  }

  clean() { this.dirt = 0; this.heat = 0; }

  // pieces that are still attached: half a front wing scraping along, a flapping floor edge, and the open end of a broken car
  _loose(c, bk) {
    const want = bk & (512 | 1024 | 4096); if (!want && !this.bits) return;
    if (!this.bits) {
      const carbon = LOOSE.mat || (LOOSE.mat = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide })), box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
      if (!LOOSE.wing) { LOOSE.wing = mergeGeometries([box(0.72, 0.02, 0.26, 0.36, 0, 0.05), box(0.7, 0.016, 0.16, 0.36, 0.06, -0.12, 0.4), box(0.03, 0.24, 0.5, 0.72, 0.08, -0.04)]); LOOSE.floor = mergeGeometries([box(0.3, 0.015, 1.5, 0.15, 0, 0), box(0.1, 0.012, 0.5, 0.34, 0, 0.4)]); LOOSE.cap = mergeGeometries([box(0.7, 0.42, 0.08, 0, 0.42, 0), box(0.09, 0.09, 0.4, 0.2, 0.3, -0.18), box(0.07, 0.07, 0.3, -0.16, 0.45, -0.12), box(0.05, 0.05, 0.5, -0.05, 0.6, -0.2, 0.4)]); }
      const mk = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = true; q.visible = false; this.root.add(q); return q; }; this.bits = { wing: mk(LOOSE.wing, new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide })), floor: mk(LOOSE.floor, carbon), cap: mk(LOOSE.cap, carbon) };
    }
    const b = this.bits, v = Math.min(1, Math.abs(c.u) / 40), t = performance.now() * 0.001, near = this.level < 2; b.wing.visible = !!(bk & 512) && near; b.floor.visible = !!(bk & 1024) && near; b.cap.visible = !!(bk & 4096) && near;
    if (b.wing.visible) { const s = bk & 128 ? 1 : -1; if (this.tint) b.wing.material.color.set(this.tint); b.wing.scale.x = s; b.wing.position.set(s * 0.2, 0.09 + Math.random() * 0.03 * v, 2.3 - 0.1 * v); b.wing.rotation.set(0.12 + Math.sin(t * 41) * 0.06 * v, s * (0.25 + 0.35 * v), s * (-0.14 + Math.sin(t * 29) * 0.05 * v)); }
    if (b.floor.visible) { const s = c.parts && c.parts.pr > c.parts.pl ? -1 : 1; b.floor.scale.x = s; b.floor.position.set(s * 0.6, 0.1, -0.35); b.floor.rotation.set(0.05 * Math.sin(t * 23) * v, 0, s * (-0.22 - Math.sin(t * 37) * 0.1 * v)); }
    if (b.cap.visible) b.cap.position.set(0, 0, -0.98);
  }

  setLOD(level) {
    if (level === this.level) return;
    this.level = level;
    for (let i = 0; i < 3; i++) this.lods[i].group.visible = i === level;
  }

  // d metres from the camera: far cars are drawn a little larger and brighter, as they would look to a real eye
  far(d) { const f = farScale(d), k = (f - 1) * 2; this.root.scale.setScalar(f); const m = this.bodyMat && this.bodyMat.userData.livery; if (m && m.uFar) m.uFar.value = 0.55 * k; }

  update(c, night, wet = 0) {
    const r = this.root;
    r.position.set(c.x, c.y + 0.02, c.z);          // tyres press 1 cm into the asphalt
    r.rotation.set(-Math.atan(c.slopeF || 0), c.psi, Math.atan(c.slopeS || 0));
    // airborne and tumbling after a big hit; lost wheels let that corner drop
    const flip = c.tumble || 0; r.position.y += (c.hop || 0) + (1 - Math.cos(flip)) * 0.42;
    const bk = c.brk || 0, li = (bk & 4 ? 1 : 0) + (bk & 16 ? 1 : 0) - (bk & 8 ? 1 : 0) - (bk & 32 ? 1 : 0), fr = (bk & 12 ? 1 : 0) - (bk & 48 ? 1 : 0);
    r.rotation.z += flip - li * 0.05; r.rotation.x += fr * 0.035;
    const m = this.bodyMat && this.bodyMat.userData.livery; if (m) { const k = c.crush || [0, 0, 0, 0]; m.uCrush.value.set(Math.sqrt(k[0]), Math.sqrt(k[1]), Math.sqrt(k[2]), Math.sqrt(k[3])); m.uBrk.value.set(bk & 1, bk & 2 ? 1 : (c.parts && c.parts.rw > 0.4) || (c.crush && c.crush[1] > 0.22) ? 0.4 : 0, bk & 128 ? 1 : 0, bk & 256 ? 1 : 0); m.uSplit.value = bk & 4096 ? 1 : 0; m.uDrs.value = c.drs || 0; }
    this._loose(c, bk);
    const L = this.lods[this.level < 0 ? 0 : this.level];
    this.contact.visible = this.contact.visible && !(c.hop > 0.08); 
    L.group.children[0].rotation.set(c.pitch, 0, c.roll);          // only the bodywork leans; the tyres stay on the road
    const spin = c.wheelSpin;
    for (let k = 0; k < L.wheels.length; k++) { const w = L.wheels[k]; w.pivot.visible = !((bk | (c.wheelOff || 0)) & (4 << k)); w.mesh.rotation.x = spin; if (w.front) w.pivot.rotation.y = c.steer; }
    if (this._cmp !== c.compound && COMPOUNDS[c.compound]) { this._cmp = c.compound; this.ringMat.color.set(COMPOUNDS[c.compound].color); }
    // grime, brake heat and lettering blur all follow how far the wheels have turned
    const turn = Math.abs(spin - this.spin0); this.spin0 = spin; if (turn < 60) { this.dirt = Math.min(1, this.dirt + turn * 0.345 * (c.surface >= 2 ? 0.0028 : 0.00003) * (1 + wet)); this.heat = Math.max(0, Math.min(1, this.heat + (c.brake > 0.2 ? c.brake * Math.min(1, (c.u || 0) / 45) * 0.07 : -0.012))); }
    if (m) m.uDirt.value = this.dirt; { const h = this.heat, e = this.rimMat.emissive; e.setRGB(1, 0.1 + 0.12 * h * h, 0.012).multiplyScalar(h * h * (1.5 + 1.1 * night)); } c.brakeHeat = this.heat;
    { const t = this.tyreMat.userData.tyre; t.uWear.value = c.wear || 0; t.uRoll.value = Math.min(1, Math.abs(c.u || 0) / 18); t.uDust.value = Math.max(0, Math.min(0.8, t.uDust.value + (c.surface >= 2 && Math.abs(c.u) > 3 ? 0.02 : -0.004))); }
    if (this.level < 2 && this.drivers) this.drivers[this.level < 0 ? 0 : this.level].update(c, this.driverHidden); this.ringMat.userData.smear.value = Math.min(2.6, Math.max(0, Math.abs(c.u || 0) - 3) * 0.07);
    const b = c.brake > 0.05 ? 1 : 0;
    const blink = wet > 0.2 && Math.sin(performance.now() * 0.025) > 0 ? 5 : 0;    // flashing rain light
    this.lightMat.color.setRGB(0.18 + b * 7 + night * 0.8 + blink, 0.0 + b * 0.25, 0.0);
  }
}
