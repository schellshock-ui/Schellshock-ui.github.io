// The "TV broadcast" picture: wet-road reflections, camera motion blur that keeps the cars sharp, and a film grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const NCARS = 6, _v = new THREE.Vector3();
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `
  precision highp float; precision highp sampler2D;
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec2 uNF;
  float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
  vec3 worldAt(vec2 uv, float d){ vec4 p = uInvVP * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;

class QuadPass extends Pass {
  constructor(uniforms, fragmentShader, shared) {
    super(); this.shared = shared;
    this.material = new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms; u.tDiffuse.value = (this.shared && this.shared.fresh) || readBuffer.texture; if (this.shared) this.shared.fresh = null; if (u.tDepth) u.tDepth.value = this.shared.depth;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

export class Broadcast {
  constructor(renderer, scene, camera, quality) {
    this.camera = camera; this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.msaa });
    rt.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    // the 3D scene gets a target of its own that no later pass writes to, so its depth stays valid; the passes use plain targets
    this.sceneRT = rt;
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    const shared = this.shared = { depth: rt.depthTexture, fresh: null };
    const rp = new RenderPass(scene, camera), base = rp.render.bind(rp);
    rp.render = (r, w, read, ...a) => { base(r, w, rt, ...a); shared.fresh = rt.texture; };
    this.composer.addPass(rp);
    this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.first = true;
    const nf = { value: new THREE.Vector2(camera.near, camera.far) }, inv = { value: this.inv };

    // ---- screen-space reflections on the wet road (the road writes its wetness into the alpha channel)
    this.ssr = new QuadPass({ tDiffuse: { value: null }, tDepth: { value: null }, uInvVP: inv, uNF: nf, uVP: { value: this.vp }, uCam: { value: camera.position }, uWet: { value: 0 }, uT: { value: 0 } }, `${COMMON}
      uniform mat4 uVP; uniform vec3 uCam; uniform float uWet; uniform float uT;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv); float mask = clamp(1.0 - c.a, 0.0, 1.0);
        if (mask < 0.03 || uWet < 0.03) { gl_FragColor = vec4(c.rgb, 1.0); return; }
        float d = texture2D(tDepth, vUv).x; vec3 P = worldAt(vUv, d); vec3 V = normalize(P - uCam);
        // tiny ripples, stretched toward the viewer, smear the reflections into long vertical streaks
        vec3 sumC = vec3(0.0); float sumA = 0.0;
        for (int k = 0; k < ${quality.ssr > 20 ? 3 : 2}; k++) {
          float n2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + float(k) * 5.588 + uT * 1.7, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec3 N = normalize(vec3(V.x * n2 * 0.034, 1.0, V.z * n2 * 0.034));
          vec3 R = reflect(V, N); R.y = max(R.y, 0.012); R = normalize(R);
          float t = 0.35 + n2 * 0.2, st = 0.35;
          for (int i = 0; i < ${quality.ssr}; i++) {
            vec3 q = P + R * t; vec4 h = uVP * vec4(q, 1.0); if (h.w <= 0.0) break;
            vec2 u = h.xy / h.w * 0.5 + 0.5; if (u.x < 0.0 || u.x > 1.0 || u.y > 1.0 || u.y < 0.0) break;
            float ds = texture2D(tDepth, u).x; float diff = h.w - lin(ds);
            if (diff > 0.0 && diff < st * 1.6 + 0.4 && ds < 0.99999) { vec2 e = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u)); float w = e.x * e.y; sumC += min(texture2D(tDiffuse, u).rgb, vec3(1.8)) * w; sumA += w; break; }
            st *= ${quality.ssr > 20 ? '1.16' : '1.3'}; t += st;
          }
        }
        vec3 hit = sumC / max(sumA, 1e-3); float got = sumA / ${quality.ssr > 20 ? '3.0' : '2.0'};
        float f = 0.10 + 0.90 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 4.0);
        gl_FragColor = vec4(mix(c.rgb, hit * 0.95, got * f * mask), 1.0);
      }`, shared);
    this.composer.addPass(this.ssr);

    // ---- lens: contact shading, depth of field, sun shafts and anamorphic flares
    this.lens = new QuadPass({ tDiffuse: { value: null }, tDepth: { value: null }, uInvVP: inv, uNF: nf, uVP: { value: this.vp }, uCam: { value: camera.position }, uFocus: { value: 10 }, uDof: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color(1, 0.8, 0.5) }, uFlare: { value: 0 }, uHaze: { value: 0 }, uHT: { value: 0 }, uAsp: { value: 1.7 } }, `${COMMON}
      uniform mat4 uVP; uniform vec3 uCam; uniform float uFocus; uniform float uDof; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uFlare; uniform float uAsp; uniform float uHaze, uHT;
      float coc(float z){ return clamp((abs(z - uFocus) - uFocus * 0.25) / z, 0.0, 1.0) * uDof; }
      void main(){
        float d = texture2D(tDepth, vUv).x, z = lin(d); vec2 hu = vUv;
        if (uHaze > 0.0 && z > 45.0 && z < 900.0 && uDof <= 0.0) { float hy = worldAt(vUv, d).y; if (hy < uCam.y + 3.0) hu += vec2(sin(vUv.y * 720.0 + uHT * 11.0) + sin(vUv.y * 410.0 - uHT * 7.0 + vUv.x * 60.0), sin(vUv.x * 330.0 + uHT * 9.0) * 0.6) * 0.0011 * uHaze * smoothstep(45.0, 220.0, z); }
        vec3 c = texture2D(tDiffuse, hu).rgb; float j = hash(gl_FragCoord.xy);
        ${quality.ao ? `if (d < 0.99999 && z < 90.0) {
          vec3 P = worldAt(vUv, d), N = normalize(cross(dFdx(P), dFdy(P))); if (dot(N, uCam - P) < 0.0) N = -N; float occ = 0.0, rad = 0.9;
          for (int i = 0; i < ${quality.ao}; i++) { float a = (float(i) + j) * 2.39996, r = sqrt((float(i) + 0.5) / ${quality.ao}.0); vec3 t = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0))), b = cross(N, t);
            vec3 q = P + (t * cos(a) * r + b * sin(a) * r + N * (0.18 + 0.5 * (1.0 - r))) * rad; vec4 h = uVP * vec4(q, 1.0); vec2 u = h.xy / h.w * 0.5 + 0.5; float df = h.w - lin(texture2D(tDepth, u).x); occ += step(0.03 + z * 0.002, df) * smoothstep(rad * 2.2, rad * 0.4, df); }
          c *= 1.0 - 0.72 * occ / ${quality.ao}.0 * smoothstep(90.0, 40.0, z); }` : ''}
        if (uDof > 0.0) { float r0 = coc(z), rr = max(r0, 0.3 * uDof), jj = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 s = c; float w = 1.0;
          for (int i = 0; i < ${quality.dof}; i++) { float a = float(i) * 2.39996 + jj * 6.2832, r = sqrt((float(i) + 0.5) / ${quality.dof}.0) * rr * 0.0062; vec2 u = vUv + vec2(cos(a), sin(a) * uAsp) * r; float zs = lin(texture2D(tDepth, u).x), k = zs < z - 0.5 ? step(r, coc(zs) * 0.0062) : step(r, r0 * 0.0062 + 1e-5); s += min(texture2D(tDiffuse, u).rgb, vec3(9.0)) * k; w += k; } c = s / w; }
        if (uSun.z > 0.0) { vec2 dir = (uSun.xy - vUv) * 0.85; float g = 0.0; for (int i = 0; i < 14; i++) { float t = (float(i) + j) / 14.0; vec2 u = vUv + dir * t; g += step(0.99999, texture2D(tDepth, clamp(u, 0.001, 0.999)).x) * (1.0 - t * 0.35); } vec2 q = (uSun.xy - vUv) * vec2(uAsp, 1.0); c += uSunCol * g / 14.0 * uSun.z * exp(-dot(q, q) * 2.2); }
        if (uFlare > 0.0) { vec3 f = vec3(0.0); for (int i = -12; i <= 12; i++) { float t = (float(i) + j - 0.5) / 12.0; vec3 q = texture2D(tDiffuse, vec2(clamp(vUv.x + t * 0.13, 0.001, 0.999), vUv.y)).rgb; f += max(q - 3.2, 0.0) * (1.0 - abs(t)); } c += min(f, vec3(14.0)) * vec3(0.35, 0.6, 1.0) * 0.0084 * uFlare; }
        gl_FragColor = vec4(c, 1.0);
      }`, shared);
    this.composer.addPass(this.lens);

    // ---- motion blur: the world streaks past, each car is blurred only by its own movement on screen
    this.cars = Array.from({ length: NCARS }, () => new THREE.Vector4(0, -999, 0, 0)); this.moves = Array.from({ length: NCARS }, () => new THREE.Vector3());
    this.blur = new QuadPass({ tDiffuse: { value: null }, tDepth: { value: null }, uInvVP: inv, uNF: nf, uPrev: { value: this.prev }, uK: { value: 0 }, uCar: { value: this.cars }, uMove: { value: this.moves } }, `${COMMON}
      uniform mat4 uPrev; uniform float uK; uniform vec4 uCar[${NCARS}]; uniform vec3 uMove[${NCARS}];
      void main(){
        float d = texture2D(tDepth, vUv).x; vec3 P = worldAt(vUv, d), Q = P; float own = 0.0;
        for (int i = 0; i < ${NCARS}; i++) {
          vec3 r = P - uCar[i].xyz; float air = step(50.0, uCar[i].w), s = sin(uCar[i].w - air * 100.0), c = cos(uCar[i].w - air * 100.0); vec2 l = vec2(r.x * c - r.z * s, r.x * s + r.z * c);
          if (abs(l.x) < 1.15 + air * 0.5 && abs(l.y) < 3.3 && r.y > 0.06 && r.y < 1.35 + air * 1.6) { Q = P - uMove[i]; own = 1.0; }
        }
        vec4 h = uPrev * vec4(Q, 1.0); vec2 v = h.w > 0.0 ? (vUv - (h.xy / h.w * 0.5 + 0.5)) * uK : vec2(0.0);
        float len = length(v); v *= min(1.0, 0.075 / max(len, 1e-5));
        vec3 sum = texture2D(tDiffuse, vUv).rgb; float w = 1.0;
        if (len > 0.0012) { float z = lin(d), j = hash(gl_FragCoord.xy) - 0.5;
          for (int i = 0; i < ${quality.blur}; i++) { float k = (float(i) + 0.5 + j) / ${quality.blur}.0 - 0.5; vec2 u = clamp(vUv + v * k, 0.001, 0.999);
            float zs = lin(texture2D(tDepth, u).x); float ok = own > 0.5 ? 1.0 : step(z - 1.5 - z * 0.25, zs); sum += texture2D(tDiffuse, u).rgb * ok; w += ok; } }
        gl_FragColor = vec4(sum / w, 1.0);
      }`, shared);
    this.composer.addPass(this.blur);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.6, 1.0); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // ---- film grade: lifted blacks, soft contrast, muted in the rain, vignette, sensor grain
    this.grade = new QuadPass({ tDiffuse: { value: null }, uT: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uFilt: { value: 0 }, uRes: { value: size.clone() } }, `
      varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT; uniform float uWet; uniform float uNight; uniform vec2 uRes; uniform float uFilt;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 q = vUv - 0.5; float r2 = dot(q, q); vec2 ca = q * r2 * 0.006;
        vec3 c = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
        vec2 px = 1.0 / uRes; vec3 b = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
        c += (c - b) * 0.35;                                              // broadcast sharpening
        float l = dot(c, vec3(0.299, 0.587, 0.114)), mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
        float vivid = smoothstep(0.12, 0.45, mx - mn);                    // strong paint colours stay strong, the rest greys out
        c = mix(vec3(l), c, mix(mix(1.02, 0.55, uWet), 1.16, vivid));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
        c = mix(vec3(0.022, 0.023, 0.026) * (1.0 + uWet), vec3(0.985), clamp(c, 0.0, 1.0));
        if (uFilt > 0.5) { float y = dot(c, vec3(0.299, 0.587, 0.114)); if (uFilt < 1.5) c = mix(vec3(y), c, 1.38); else if (uFilt < 2.5) c *= vec3(1.1, 1.0, 0.84); else if (uFilt < 3.5) c = mix(vec3(y), c, 0.8) * vec3(0.88, 1.0, 1.14); else c = vec3(smoothstep(0.02, 0.92, y)); }      // photo mode looks
        c *= 1.0 - r2 * 0.62;
        c += (hash(gl_FragCoord.xy * 0.73 + fract(uT) * 91.0) - 0.5) * (0.028 + 0.03 * uNight) * (1.0 - 0.6 * l);
        gl_FragColor = vec4(c, 1.0);
      }`, shared);
    this.composer.addPass(this.grade);
  }

  // call once per frame after the camera and cars have moved
  // cheaper drawing for phones that cannot keep up: 1 drops road reflections and motion blur, 2 drops the glow as well
  tier(n) { this.low = n; this.blur.enabled = n < 1; this.bloom.enabled = n < 2; }

  track(dt, cars, focus, cut, amount) {
    const cam = this.camera; cam.updateMatrixWorld();
    this.prev.copy(this.vp); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.vp).invert();
    if (this.first || cut) { this.prev.copy(this.vp); this.first = false; }
    const near = cars.filter((c) => !c.removed).map((c) => [c, c === focus ? -1 : (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2]).sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < NCARS; i++) {
      const c = near[i] && near[i][0]; if (!c) { this.cars[i].set(0, -999, 0, 0); continue; }
      const air = (c.hop || 0) > 0.08; this.cars[i].set(c.x, c.y + (c.hop || 0) - (air ? 1.1 : 0), c.z, c.psi + (air ? 100 : 0));      // flying cars get a taller box, so they stay sharp too
      const jump = c._px === undefined || Math.hypot(c.x - c._px, c.z - c._pz) > 15;
      this.moves[i].set(jump ? 0 : c.x - c._px, jump ? 0 : c.y + (c.hop || 0) - c._py, jump ? 0 : c.z - c._pz);
    }
    for (const c of cars) { c._px = c.x; c._py = c.y + (c.hop || 0); c._pz = c.z; }
    this.blur.material.uniforms.uK.value = cut || dt <= 0 ? 0 : amount * Math.min(2, (1 / 60) / dt);
  }

  // focus distance and depth-of-field strength, sun direction, flare strength
  film(focus, dof, sunDir, sun, col, flare) {
    const u = this.lens.material.uniforms, c = this.camera; const f0 = u.uFocus.value; u.uFocus.value = Math.abs(focus - f0) > f0 * 0.5 ? focus : f0 + (focus - f0) * 0.35; u.uDof.value = dof; u.uFlare.value = flare; u.uAsp.value = c.aspect; u.uSunCol.value.copy(col);
    const v = _v.copy(sunDir).multiplyScalar(1000).add(c.position).applyMatrix4(c.matrixWorldInverse); const front = -v.z / v.length(); v.applyMatrix4(c.projectionMatrix); u.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, front > 0.15 ? sun * Math.min(1, (front - 0.15) * 3) : 0);
  }

  render(dt, wet, night, time) {
    this.ssr.enabled = wet > 0.05 && !this.low; this.ssr.material.uniforms.uWet.value = wet; this.ssr.material.uniforms.uT.value = (time * 60) % 97;
    this.ssr.material.uniforms.uNF.value.set(this.camera.near, this.camera.far);
    const g = this.grade.material.uniforms; g.uT.value = time; g.uWet.value = wet; g.uNight.value = night;
    this.composer.render(dt);
  }
  setSize(w, h, pr) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.sceneRT.setSize(Math.floor(w * pr), Math.floor(h * pr)); this.grade.material.uniforms.uRes.value.set(w * pr, h * pr); this.first = true; }
  dispose() { for (const p of this.composer.passes) if (p.dispose) p.dispose(); this.composer.dispose(); this.sceneRT.depthTexture.dispose(); this.sceneRT.dispose(); }
}
