// Shared uniforms and shader helpers used by every lit surface in the game.
import * as THREE from 'three';

export const NUM_SPOT = 6; // nearest floodlights that give moving highlights on cars and asphalt

export const U = {
  uNight: { value: 0 },                                  // 0 = day, 1 = full night (floodlights on)
  uFloodCol: { value: new THREE.Color(1.0, 0.96, 0.88).multiplyScalar(0.95) }, // colour of the track lights
  uSpotPos: { value: Array.from({ length: NUM_SPOT }, () => new THREE.Vector3(0, -1000, 0)) }, // view space
  uWet: { value: 0 },
  uShower: { value: new THREE.Vector4(0, 1, 0, 1) },      // a local downpour: centre and half width in metres along the lap, strength, lap length
  uDry: { value: 0 },                                     // how far the racing line has dried ahead of the rest
  uRubber: { value: 0.3 },                                // rubber laid on the racing line, and marbles thrown off it
  uTime: { value: 0 },
  uCheer: { value: 0 },                                   // how excited the crowd is, 0..1
  uRim: { value: new THREE.Color(0, 0, 0) },              // sky light catching the edges of cars and people at dusk
  uTrk: { value: 1 },                                    // brightness of trackside reflections in the paint
};

// Adds baked floodlight pools (vertex attribute aFlood, or a constant) to a standard material.
export function floodify(mat, opts = {}) {
  const constant = opts.constant;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev(shader, renderer);
    shader.uniforms.uNight = U.uNight;
    shader.uniforms.uFloodCol = U.uFloodCol;
    if (constant === undefined) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aFlood;\nvarying float vFlood;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlood = aFlood;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFlood;\nuniform float uNight;\nuniform vec3 uFloodCol;');
    } else {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nconst float vFlood = ${constant.toFixed(3)};\nuniform float uNight;\nuniform vec3 uFloodCol;`);
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nfloat fk = mix(1.0, clamp(vFlood * 1.25, 0.015, 1.0), uNight);\nreflectedLight.directDiffuse *= fk; reflectedLight.directSpecular *= fk;\nreflectedLight.directDiffuse += diffuseColor.rgb * uFloodCol * (vFlood * uNight);'
    );
  };
  mat.customProgramCacheKey = () => 'flood' + (constant === undefined ? 'A' : constant.toFixed(3)) + (opts.key || '');
  return mat;
}

// GLSL: glossy highlights from the nearest floodlights (view space). Needs geometryNormal / geometryViewDir.
export const SPOT_PARS = `
uniform vec3 uSpotPos[${NUM_SPOT}];
uniform float uNight;
uniform vec3 uFloodCol;
vec3 spotSpecular(vec3 N, vec3 V, vec3 P, float shininess, float strength) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${NUM_SPOT}; i++) {
    vec3 L = uSpotPos[i] - P;
    float d2 = dot(L, L);
    L *= inversesqrt(d2);
    vec3 H = normalize(L + V);
    float nl = max(dot(N, L), 0.0);
    float s = pow(max(dot(N, H), 0.0), shininess) * nl;
    sum += uFloodCol * s * strength * (2600.0 / (d2 + 2600.0));
  }
  return sum * uNight;
}
vec3 spotDiffuse(vec3 N, vec3 P) {
  float sum = 0.0;
  for (int i = 0; i < ${NUM_SPOT}; i++) {
    vec3 L = uSpotPos[i] - P;
    float d2 = dot(L, L);
    L *= inversesqrt(d2);
    sum += max(dot(N, L), 0.0) * (1500.0 / (d2 + 1500.0));
  }
  return uFloodCol * sum * uNight;
}`;

export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = opts.wrapS || THREE.RepeatWrapping;
  t.wrapT = opts.wrapT || THREE.RepeatWrapping;
  t.anisotropy = opts.aniso || 4;
  return t;
}

// small deterministic random generator so the circuit looks the same on every load
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// how much larger a car d metres away is drawn, so it stays readable on a small screen
export const farScale = (d) => 1 + 0.5 * Math.max(0, Math.min(1, (d - 12) / 62));

// GLSL: a soft edge light from the sky, so dark shapes never melt into a dark road
export const RIM_PARS = `uniform vec3 uRim;
vec3 rimLight(vec3 N, vec3 V, float p) { float up = inverseTransformDirection(N, viewMatrix).y * 0.5 + 0.5; return uRim * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), p) * (0.25 + 0.75 * up); }`;
