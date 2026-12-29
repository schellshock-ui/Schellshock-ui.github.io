// Sky, sun, time of day, image based lighting and the night floodlight mood.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CloudSky } from './clouds.js';
import { U, canvasTexture, clamp, lerp, smooth, rng } from './shared.js';

export const PRESETS = { Dawn: 6.9, Noon: 12.5, 'Golden hour': 17.6, Dusk: 18.75, Night: 22 };

const _fc = new THREE.Color();
export class SkySystem {
  constructor(scene, renderer, track) {
    this.scene = scene; this.renderer = renderer; this.track = track;
    this.time = 12.5; this.night = 0; this.rain = 0; this._envRain = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);

    // visible sky: a painted gradient dome (rich blues by day, warm bands at sunset). Lighting still comes from the physical sky below.
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uZen: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uHorSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 0.2 }, uDisc: { value: 1 }, uInvExp: { value: 1 }, uFog: { value: 0 }, uFogC: { value: new THREE.Color() }, uFlash: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vP; uniform vec3 uZen; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uHorSun; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uGlow; uniform float uDisc; uniform float uInvExp, uFog, uFlash; uniform vec3 uFogC;
        void main(){ vec3 d = normalize(vP); float h = max(d.y, 0.0);
          float az = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5)), 0.0);
          vec3 hor = mix(uHor, uHorSun, az * az);
          vec3 c = mix(hor, uMid, smoothstep(0.0, 0.24, h)); c = mix(c, uZen, smoothstep(0.16, 0.8, h));
          float sd = max(dot(d, uSunDir), 0.0);
          c += uSunCol * (pow(sd, 5.0) * uGlow + pow(sd, 90.0) * uGlow * 2.0 + smoothstep(0.99955, 0.9998, sd) * uDisc);
          c = mix(c, hor * 0.85, smoothstep(0.0, -0.06, d.y));
          c += vec3(0.5, 0.6, 0.85) * uFlash * (0.4 + 0.6 * (1.0 - h));
          c = mix(c, uFogC / max(uInvExp, 0.1), uFog * smoothstep(0.75, 0.0, h));
          gl_FragColor = vec4(c * uInvExp, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(8500, 32, 16), this.domeMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    scene.add(this.sky);

    // night dome: deep navy with a warm glow at the horizon, plus stars
    this.nightMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vP; uniform float uA;
        void main(){ float h = normalize(vP).y; vec3 top = vec3(0.004,0.008,0.028); vec3 mid = vec3(0.016,0.028,0.07); vec3 hor = vec3(0.10,0.075,0.06);
          vec3 c = mix(mid, top, smoothstep(0.05,0.7,h)); c = mix(hor, c, smoothstep(-0.02,0.2,h));
          gl_FragColor = vec4(c, uA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.nightDome = new THREE.Mesh(new THREE.SphereGeometry(8000, 24, 12), this.nightMat); this.nightDome.renderOrder = -9; scene.add(this.nightDome);
    const R = rng(5), sp = [];
    for (let i = 0; i < 1400; i++) { const a = R() * 6.283, y = 0.04 + R() * 0.96, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 7000, y * 7000, Math.sin(a) * r * 7000); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xcfd8ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat); this.stars.renderOrder = -8; scene.add(this.stars);

    // clouds: one soft noise texture on a high flat layer
    const ct = canvasTexture(512, 512, (c, w, h) => {
      const R2 = rng(21), img = c.createImageData(w, h), oct = [];
      for (const s of [4, 8, 16, 32, 64]) { const g = new Float32Array(s * s); for (let i = 0; i < g.length; i++) g[i] = R2(); oct.push([s, g]); }
      const samp = (s, g, u, v) => { const x = u * s, y = v * s, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = g[(y0 % s) * s + (x0 % s)], b = g[(y0 % s) * s + ((x0 + 1) % s)], d = g[((y0 + 1) % s) * s + (x0 % s)], e = g[((y0 + 1) % s) * s + ((x0 + 1) % s)];
        return a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = 0, amp = 0.5; for (const [s, g] of oct) { v += samp(s, g, x / w, y / h) * amp; amp *= 0.5; }
        const a = smooth(0.5, 0.74, v), i = (y * w + x) * 4;
        const shade = 255 - 70 * smooth(0.6, 0.9, v);
        img.data[i] = shade; img.data[i + 1] = shade; img.data[i + 2] = shade; img.data[i + 3] = a * 235;
      }
      c.putImageData(img, 0, 0);
    });
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { map: { value: ct }, uColor: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 0.9 }, uOff: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 vL; varying vec3 vWp; void main(){ vL = position; vec4 w = modelMatrix * vec4(position,1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uColor; uniform float uOpacity; uniform vec2 uOff; varying vec3 vL; varying vec3 vWp;
        void main(){ vec4 t = texture2D(map, vWp.xz / 3800.0 + uOff); float fade = 1.0 - smoothstep(1300.0, 2500.0, length(vL.xz));
          gl_FragColor = vec4(uColor * (t.rgb), t.a * uOpacity * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const cg = new THREE.PlaneGeometry(5200, 5200, 1, 1); cg.rotateX(Math.PI / 2);
    this.clouds = new THREE.Mesh(cg, this.cloudMat); this.clouds.position.y = 430; this.clouds.renderOrder = -7; this.clouds.frustumCulled = false; scene.add(this.clouds);

    this.vol = new CloudSky(scene, renderer, false);
    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a5138, 0.6);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xbfd0e0, 0.00042);

    // environment (reflections) rendered from a tiny copy of the sky
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envSky = new Sky(); this.envSky.scale.setScalar(900); this.envScene.add(this.envSky);
    this.envNight = new THREE.Mesh(new THREE.SphereGeometry(800, 16, 8), this.nightMat.clone()); this.envScene.add(this.envNight);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(880, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a3d3a })); ground.position.y = -2; this.envScene.add(ground);
    this.envGround = ground;
    // bright panels that show up as floodlight reflections in the paint at night
    this.envLampMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const lamps = [];
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283 + 0.3, g = new THREE.PlaneGeometry(46, 16); g.lookAt(new THREE.Vector3(-Math.cos(a), -0.6, -Math.sin(a))); g.translate(Math.cos(a) * 420, 250 + (k % 2) * 60, Math.sin(a) * 420); const m = new THREE.Mesh(g, this.envLampMat); this.envScene.add(m); lamps.push(m); }
    // a dark treeline and pale cloud banks give metal something to reflect
    this.envRim = new THREE.Mesh(new THREE.CylinderGeometry(700, 700, 90, 32, 1, true).translate(0, 42, 0), new THREE.MeshBasicMaterial({ color: 0x0c110b, side: THREE.BackSide })); this.envScene.add(this.envRim);
    this.envCloud = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let k = 0; k < 7; k++) { const a = k * 2.4, r = 420, g = new THREE.CircleGeometry(60 + (k % 3) * 26, 16); g.scale(2.2, 0.55, 1); const m = new THREE.Mesh(g, this.envCloud); m.position.set(Math.cos(a) * r, 190 + (k % 4) * 70, Math.sin(a) * r); m.lookAt(0, 0, 0); this.envScene.add(m); }
    this.envGrey = new THREE.Mesh(new THREE.SphereGeometry(760, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false })); this.envScene.add(this.envGrey);
    this.envRT = null; this._envDirty = true; this._envTimer = 0;
  }

  setShadowQuality(size) {
    this.sun.castShadow = size > 0;
    if (size > 0) {
      const s = this.sun.shadow;
      s.mapSize.set(size, size); s.camera.near = 10; s.camera.far = 260;
      s.camera.left = -34; s.camera.right = 34; s.camera.top = 34; s.camera.bottom = -34;
      s.bias = -0.0006; s.normalBias = 0.04; s.camera.updateProjectionMatrix();
      if (s.map) { s.map.dispose(); s.map = null; }
    }
  }

  // rain 0..1 greys the sky, softens the sun and thickens the air
  setRain(r) {
    if (Math.abs(r - this.rain) < 0.04 && !(r === 0 && this.rain !== 0)) return;
    this.rain = r; const env = Math.abs(r - this._envRain) > 0.2; this.setTime(this.time); if (env) this._envRain = r; else this._envDirty = false;
  }

  setTime(t) {
    this.time = ((t % 24) + 24) % 24;
    const day = (this.time - 6.2) / 12.3;                                   // 0 sunrise .. 1 sunset
    const elev = THREE.MathUtils.degToRad(64 * Math.sin(Math.PI * day)) - (day < 0 || day > 1 ? 0 : 0);
    const el = day >= 0 && day <= 1 ? elev : THREE.MathUtils.degToRad(-64 * Math.abs(Math.sin(Math.PI * day)) * 0.9);
    const az = THREE.MathUtils.degToRad(248 - 228 * clamp(day, -0.3, 1.3));     // rises behind the grid, sets beyond turn 1
    this.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const elDeg = THREE.MathUtils.radToDeg(el);
    const night = smooth(3.5, -5, elDeg);            // 0 day .. 1 night
    const tw = smooth(11, 2, elDeg) * smooth(-13, -4, elDeg);      // twilight: the whole sky glows while the sun sits on the horizon
    const low = 1 - smooth(4, 28, elDeg);            // 1 near the horizon
    this.night = night; this.elDeg = elDeg; this.low = low;

    for (const sky of [this.envSky]) {
      const u = sky.material.uniforms;
      u.sunPosition.value.copy(this.sunDir);
      u.turbidity.value = lerp(1.4, 9, low); u.rayleigh.value = lerp(1.7, 3.2, low);
      u.mieCoefficient.value = lerp(0.002, 0.012, low); u.mieDirectionalG.value = 0.82;
    }
    {
      const C = (hex) => new THREE.Color(hex), du = this.domeMat.uniforms, dk = smooth(0.0, 0.7, night);
      const mix3 = (day, gold, dusk) => C(day).lerp(C(gold), low).lerp(C(dusk), dk);
      du.uZen.value.copy(mix3('#1a56c0', '#27407e', '#070c26'));
      du.uMid.value.copy(mix3('#4a8fe4', '#8c8fbe', '#262652'));
      du.uHor.value.copy(mix3('#b4d2f0', '#e6a37c', '#6a4460'));
      du.uHorSun.value.copy(mix3('#d6e6f6', '#ffb45e', '#e86f38'));
      du.uSunDir.value.copy(this.sunDir);
      du.uSunCol.value.setRGB(1, lerp(0.96, 0.62, low), lerp(0.88, 0.3, low));
      du.uGlow.value = lerp(0.16, 0.55, low) * (1 - night);
      du.uDisc.value = 6 * (1 - night) * (1 - Math.min(1, this.rain * 2));
      du.uGlow.value *= 1 - 0.85 * this.rain;
      const grey = (hex, k) => du[k].value.lerp(C(hex).multiplyScalar(lerp(1, 0.17, night)), Math.min(1, this.rain * 1.3) * 0.9);
      grey('#5d6873', 'uZen'); grey('#7e8993', 'uMid'); grey('#a3abb2', 'uHor'); grey('#adb2b6', 'uHorSun');
    }
    this.nightMat.uniforms.uA.value = night; this.envNight.material.uniforms.uA.value = night;
    this.starMat.opacity = night * 0.9 * (1 - Math.min(1, this.rain * 1.5));

    // sun colour: white at noon, deep orange at the horizon
    const sunCol = new THREE.Color().setRGB(1, lerp(0.97, 0.58, low), lerp(0.92, 0.22, Math.pow(low, 0.8)));
    const dayI = smooth(-3, 8, elDeg);
    const keyNight = new THREE.Color(0.86, 0.92, 1.0);
    this.sun.color.copy(sunCol).lerp(keyNight, night);
    this.sun.intensity = lerp(lerp(8.0, 5.4, 1 - low) * dayI, 1.7, night);
    // at night the "sun" becomes the key light of the stadium lighting: steep and cool
    this.lightDir = this.sunDir.clone().lerp(new THREE.Vector3(0.25, 0.92, 0.3), smooth(0.0, 0.6, night)).normalize();

    const skyCol = new THREE.Color().setRGB(lerp(0.62, 0.95, low), lerp(0.76, 0.66, low), lerp(1.0, 0.6, low));
    const gndCol = new THREE.Color().setRGB(lerp(0.3, 0.42, low), lerp(0.32, 0.3, low), lerp(0.24, 0.22, low));
    this.hemi.color.copy(skyCol).lerp(new THREE.Color(0.16, 0.22, 0.42), night);
    this.hemi.groundColor.copy(gndCol).lerp(new THREE.Color(0.05, 0.05, 0.06), night);
    this.hemi.intensity = lerp(lerp(1.35, 1.6, low), 0.62, night) + 0.8 * tw;
    this.hemi.color.lerp(new THREE.Color(0.86, 0.74, 0.92), tw * 0.6); this.hemi.groundColor.lerp(new THREE.Color(0.34, 0.27, 0.26), tw * 0.6);
    U.uRim.value.setRGB(1.0, 0.62, 0.5).multiplyScalar(0.7 * tw).add(new THREE.Color(0.62, 0.74, 1.0).multiplyScalar(0.34 * night)).add(new THREE.Color(0.7, 0.8, 1.0).multiplyScalar(0.1 * (1 - night)));

    const fogDay = new THREE.Color().setRGB(lerp(0.62, 0.74, low), lerp(0.74, 0.52, low), lerp(0.88, 0.4, low));
    this.scene.fog.color.copy(fogDay).lerp(new THREE.Color(0.012, 0.018, 0.04), night);
    this.scene.fog.density = lerp(0.00034, 0.00046, low) * lerp(1, 0.55, night);

    const cl = new THREE.Color().setRGB(1, lerp(1, 0.72, low), lerp(1, 0.56, low)).multiplyScalar(lerp(1.0, 0.9, low));
    this.cloudMat.uniforms.uColor.value.copy(cl).multiplyScalar(lerp(1.5, 1.1, low)).lerp(new THREE.Color(0.02, 0.025, 0.045), night);
    this.cloudMat.uniforms.uOpacity.value = lerp(0.92, 0.6, night);

    { const w = new THREE.Color(1, lerp(0.95, 0.60, low), lerp(0.86, 0.34, low)).multiplyScalar(lerp(2.5, 2.1, low)), lo = new THREE.Color(0.30, 0.37, 0.48).lerp(new THREE.Color(0.34, 0.24, 0.26), low), hi = new THREE.Color(0.62, 0.74, 0.92).lerp(new THREE.Color(0.62, 0.48, 0.50), low); this.vol.want(this.sunDir, w, lo, hi); this.volN = lerp(1, 0.028, night); }
    this.envLampMat.color.setRGB(26 * night, 25 * night, 23 * night);
    this.envGround.material.color.setRGB(lerp(0.2, 0.05, night), lerp(0.21, 0.05, night), lerp(0.2, 0.055, night));

    U.uNight.value = night;
    { const k = lerp(lerp(3.2, 1.7, low), 0.03, night); this.envCloud.color.setRGB(k, k * lerp(1, 0.78, low), k * lerp(1, 0.6, low)); }
    this.envGrey.material.opacity = Math.max(Math.min(0.92, this.rain * 1.2), 0.62 * tw * (1 - night)); if (tw * (1 - night) > this.rain * 1.2) this.envGrey.material.color.setRGB(0.85, 0.56, 0.52); else { const k = lerp(1.0, 0.045, night); this.envGrey.material.color.setRGB(k * 0.92, k * 0.97, k); }
    this.exposure = lerp(lerp(0.62, 0.88, low), 1.06, night) + 0.1 * tw;
    this.renderer.toneMappingExposure = this.exposure;
    this.domeMat.uniforms.uInvExp.value = 0.85 / this.exposure;
    const rk = Math.min(1, this.rain * 1.2);
    this.sun.intensity *= lerp(1, lerp(0.22, 0.9, night), rk); this.hemi.intensity *= lerp(1, 1.5, rk);
    this.scene.fog.density *= 1 + 3.2 * this.rain;
    this.scene.fog.color.lerp(new THREE.Color('#8f999f').multiplyScalar(lerp(1, 0.13, night)), rk * 0.9);
    this.cloudMat.uniforms.uOpacity.value *= 1 - 0.7 * rk;
    this.fogBase = this.scene.fog.density; this.fogCol = this.scene.fog.color.clone(); this.hemiBase = this.hemi.intensity; this.sunBase = this.sun.intensity;
    this.track.beamMat.uniforms.uA.value = 0;
    this.scene.environmentIntensity = this.envBase = lerp(0.30, 0.8, night) + 0.3 * tw;
    U.uTrk.value = lerp(lerp(1.9, 1.2, low) * (1 - 0.6 * this.rain), 0.5, night);
    this.carEnv = lerp(lerp(0.62, 0.85, low), 1.5, night) + 0.45 * tw;
    this.track.setNight(night, this.scene.fog.color.clone().lerp(new THREE.Color(1, 1, 1), 0.35 * (1 - night)));
    this._envDirty = true;
  }

  // the clock moving during a race: cheap light changes often, a new reflection picture only now and then
  drift(t) { const e = this._envT === undefined ? t : this._envT, dirty = this._envDirty; this.setTime(t); this._envDirty = dirty || Math.abs(t - e) > 0.13; }

  // keep the shadow frustum and sky centred on the camera target
  update(dt, focus, camera) {
    // morning fog and lightning sit on top of the time of day
    { const f = this.fog || 0, fl = this.flash || 0, F = this.scene.fog; F.density = this.fogBase * (1 + 10 * f); F.color.copy(this.fogCol).lerp(_fc.setRGB(0.66, 0.69, 0.71).multiplyScalar(lerp(1, 0.09, this.night)), f * 0.85); if (fl > 0.01) F.color.lerp(_fc.setRGB(0.5, 0.58, 0.75), fl * 0.5);
      this.hemi.intensity = this.hemiBase * (1 + 3.2 * f) + fl * 3.2; this.sun.intensity = this.sunBase * (1 - 0.72 * f * (1 - this.night)); const u = this.domeMat.uniforms; u.uFog.value = Math.min(1, f * 1.15); u.uFogC.value.copy(F.color); u.uFlash.value = fl; this.nightMat.uniforms.uA.value = this.night * (1 - 0.55 * Math.max(f, fl)); this.cloudMat.uniforms.uOpacity.value = Math.min(this.cloudMat.uniforms.uOpacity.value, 1 - f); }
    this.scene.environmentIntensity = this.envBase * (1 - 0.6 * (this.roof || 0)); if (this.roof > 0.01) { const r = this.roof; this.hemi.intensity *= 1 - 0.72 * r; this.sun.intensity *= 1 - 0.6 * r * (1 - this.night); }
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 120);
    this.sun.target.position.copy(focus); this.sun.target.updateMatrixWorld();
    this.sky.position.copy(camera.position); this.nightDome.position.copy(camera.position); this.stars.position.copy(camera.position);
    { const v = this.vol; v.step(); const wet = Math.min(1, this.rain * 1.6 + (this.fog || 0) * 1.4); v.dome.visible = !!v.ready && wet < 0.98; this.clouds.visible = !v.ready || wet > 0.4; v.dome.position.copy(camera.position); v.dome.rotation.y += dt * 0.0006; v.mat.uniforms.uA.value = 1 - wet; v.mat.uniforms.uK.value = this.domeMat.uniforms.uInvExp.value * (this.volN || 1); }
    this.clouds.position.x = camera.position.x; this.clouds.position.z = camera.position.z;
    this.cloudMat.uniforms.uOff.value.x += dt * 0.0008;
    this._envTimer -= dt;
    if (this._envDirty && this._envTimer <= 0) { this.refreshEnv(); this._envTimer = 0.25; }
  }

  refreshEnv() {
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 2000);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt; this.scene.environment = rt.texture; this._envDirty = false; this._envT = this.time;
    if (this.onEnv) this.onEnv(rt.texture);
  }
}
