// Rain streaks and one shared particle pool: tyre smoke, spray, gravel dust and sparks.
import * as THREE from 'three';
import { clamp } from './shared.js';

const lerp3 = (a, b, t) => a + (b - a) * t, MAX = 2400, DROPS = 1500, BOX = 34;

export class Effects {
  constructor(scene) {
    // ---- rain: line streaks that wrap around the camera inside a box, animated entirely in the shader
    const p = new Float32Array(DROPS * 6), e = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const x = Math.random() * BOX, y = Math.random() * BOX, z = Math.random() * BOX;
      p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uA: { value: 0 }, uCol: { value: new THREE.Color(0.7, 0.78, 0.88) } },
      vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uCam; uniform vec3 uVel; varying float vA;
        void main(){ vec3 fall = vec3(1.5, -13.0, 0.8); vec3 q = position + fall * uT;
          q = mod(q - uCam + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCam;
          q += (fall - uVel) * 0.022 * aEnd; vA = 1.0 - aEnd * 0.8;
          gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
      fragmentShader: 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, uA * vA); }',
    });
    this.rain = new THREE.LineSegments(g, this.rainMat); this.rain.frustumCulled = false; this.rain.renderOrder = 12; this.rain.visible = false;
    scene.add(this.rain);

    // ---- particle pool
    this.n = 0;
    this.pos = new Float32Array(MAX * 3); this.vel = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 4); this.size = new Float32Array(MAX);
    this.life = new Float32Array(MAX); this.max = new Float32Array(MAX); this.grow = new Float32Array(MAX); this.a0 = new Float32Array(MAX); this.grav = new Float32Array(MAX);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uH: { value: 400 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uH; varying vec4 vC;
        void main(){ vC = aCol; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(aSize * uH * projectionMatrix[1][1] / max(-m.z, 0.5), uH * 0.7); vC.a *= smoothstep(1.0, 4.0, -m.z); }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(d)); if (a * vC.a < 0.004) discard; gl_FragColor = vec4(vC.rgb, vC.a * a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(pg, this.pMat); this.points.frustumCulled = false; this.points.renderOrder = 11; scene.add(this.points);
    this.head = 0; this._acc = 0;
  }

  emit(x, y, z, vx, vy, vz, r, g, b, a, size, grow, life, grav = 0) {
    const i = this.head; this.head = (this.head + 1) % MAX;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.col.set([r, g, b, 0], i * 4);
    this.a0[i] = a; this.size[i] = size; this.grow[i] = grow; this.life[i] = life; this.max[i] = life; this.grav[i] = grav;
  }

  clear() { this.life.fill(0); }

  // one firework shell bursting at (x, y, z)
  burst(x, y, z, col, n = 90) { for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - u * u), v = 13 + Math.random() * 5; this.emit(x, y, z, Math.cos(a) * q * v, u * v + 2, Math.sin(a) * q * v, col[0], col[1], col[2], 1, 0.5, -0.12, 1.3 + Math.random() * 0.9, -4.5); } }
  confetti(x, y, z, cols) { const c = cols[Math.floor(Math.random() * cols.length)]; this.emit(x, y, z, (Math.random() - 0.5) * 2.5, -0.4, (Math.random() - 0.5) * 2.5, c[0], c[1], c[2], 1, 0.055, 0, 4, -0.35); }

  update(dt, cars, camera, race, night, height) {
    // rain
    const u = this.rainMat.uniforms, vis = (this.rainNow = race.rainHere() * (1 - (this.shelter || 0))) > 0.03;
    this.rain.visible = vis;
    if (vis) {
      const c = race.player; u.uT.value = (u.uT.value + dt) % 1000; u.uCam.value.copy(camera.position);
      u.uVel.value.set(Math.sin(c.psi) * c.u, 0, Math.cos(c.psi) * c.u); u.uA.value = this.rainNow * (0.42 - 0.12 * night);
    }
    // emitters: 40 ticks a second, only for cars near the camera
    this._acc += dt;
    let wet = race.track.wet; const lum = 0.75 - 0.42 * night, R = Math.random;
    if (this._acc > 0.025) {
      this._acc = 0;
      for (const c of cars) if (!(c.brk & 64)) c._lit = 0; else if (!c.removed) {                   // burning wreck: flames, embers and a black column
        const fx = Math.sin(c.psi), fz = Math.cos(c.psi), up = c.y + 0.45 + (c.hop || 0);
        const k0 = c._lit ? 1 : 2.2; if (!c._lit) { c._lit = 1; for (let k = 0; k < 110; k++) { const a = R() * 6.283, v = 2 + R() * 7, e = R(); this.emit(c.x + (R() - 0.5), up, c.z + (R() - 0.5), Math.cos(a) * v + fx * c.u * 0.5, 2 + R() * 7, Math.sin(a) * v + fz * c.u * 0.5, 2.3, 0.3 + e * 0.75, 0.02 + e * 0.08, 0.42, 0.5 + R() * 0.8, 1.1, 0.5 + R() * 0.6, 1.5); } }
        for (let k = 0; k < 4.5 * k0; k++) { const a = -2.1 + R() * 2.3, q = (R() - 0.5) * 1.4, e = R(); this.emit(c.x + fx * a + fz * q, up - 0.2 + R() * 0.5, c.z + fz * a - fx * q, fx * c.u * 0.6 + 0.6 + (R() - 0.5) * 1.1, 2.6 + R() * 3.6, fz * c.u * 0.6 + (R() - 0.5) * 1.1, 2.0, 0.2 + e * 0.62, 0.012 + e * e * 0.06, 0.27, 0.35 + R() * 0.65, 0.45 - R() * 0.75, 0.6 + R() * 0.95, 2.9); }
        const g = lerp3(0.03, 0.06, night); if (R() < 0.7) this.emit(c.x + fx * (-1.4 + R() * 2.2), up + 2 + R() * 1.2, c.z + fz * (-1 + R() * 1.6), 1.2 + R() * 1.6, 3 + R() * 2, (R() - 0.5) * 1.6, g * 1.5, g * 0.85, g * 0.6, 0.34, 1.0 + R() * 0.7, 1.9, 1.8 + R() * 1.5, 0.4);
        if (R() < 0.85) this.emit(c.x + (R() - 0.5) * 2, up + 0.5 + R(), c.z + (R() - 0.5) * 2, (R() - 0.3) * 5, 3 + R() * 6, (R() - 0.5) * 5, 10, 3.6, 0.6, 1, 0.035, 0, 0.8 + R() * 1.3, -1.2);
      }
      for (const c of cars) {                                                    // smoking engines and carbon scraping along the road
        if (c.removed || !(c.brk & (512 | 1024 | 2048))) continue; const dx = c.x - camera.position.x, dz = c.z - camera.position.z; if (dx * dx + dz * dz > 22500) continue; const fx = Math.sin(c.psi), fz = Math.cos(c.psi), sp = Math.abs(c.u);
        if (c.brk & 2048 && !(c.brk & 64)) { const g = lum * (0.5 + R() * 0.25), q = c.parts ? c.parts.eng : 1; if (R() < 0.35 + 0.65 * q) this.emit(c.x - fx * 2 + (R() - 0.5) * 0.5, c.y + 0.55, c.z - fz * 2 + (R() - 0.5) * 0.5, fx * sp * 0.35 + (R() - 0.5) * 1.6, 1.4 + R() * 1.6, fz * sp * 0.35 + (R() - 0.5) * 1.6, g, g * 1.02, g * 1.08, 0.14 + 0.2 * q, 0.7, 3.4, 1.6 + R() * 1.2, 0.3); }
        if (sp > 14 && R() < 0.75) { const f = c.brk & 512 ? 2.3 : -0.4, s = c.brk & 512 ? (c.brk & 128 ? 0.6 : -0.6) : 0.75; for (let k = 0; k < 2; k++) this.emit(c.x + fx * f + fz * s, c.y + 0.05, c.z + fz * f - fx * s, fx * sp * 0.6 + (R() - 0.5) * 4, 0.8 + R() * 2.4, fz * sp * 0.6 + (R() - 0.5) * 4, 7, 2.9, 0.7, 1, 0.045, 0, 0.3 + R() * 0.35, -9); }
      }
      for (const c of cars) {
        const dx = c.x - camera.position.x, dz = c.z - camera.position.z;
        if (dx * dx + dz * dz > 6400) continue; wet = c.localWet === undefined ? race.track.wet : c.localWet;
        const fx = Math.sin(c.psi), fz = Math.cos(c.psi), sp = Math.abs(c.u), side = R() < 0.5 ? 0.8 : -0.8;
        const wx = c.x - fx * 1.9 + fz * side, wz = c.z - fz * 1.9 - fx * side, y = c.y + 0.12;
        if (wet > 0.15 && sp > 16 && c.surface < 2) this.emit(wx, y + 0.1, wz, fx * sp * 0.45 + (R() - 0.5) * 2, 1.2 + sp * 0.02 + R(), fz * sp * 0.45 + (R() - 0.5) * 2, lum, lum * 1.03, lum * 1.08, Math.min(c.isPlayer ? 0.16 : 0.085, wet * sp * 0.003), 0.7, 3.6, 0.9);
        if (wet > 0.15 && sp > 30 && c.surface < 2) { // the rooster tail thrown up by the diffuser hangs behind the car
          this.emit(c.x - fx * 2.6, c.y + 0.5, c.z - fz * 2.6, fx * sp * 0.6 + (R() - 0.5) * 3, 2.4 + R() * 2, fz * sp * 0.6 + (R() - 0.5) * 3, lum, lum * 1.02, lum * 1.05, Math.min(c.isPlayer ? 0.16 : 0.085, wet * sp * 0.0022), 0.9, 4.2, 1.05);
        } else if (wet > 0.15 && sp > 16 && c.surface < 2) { /* tyre spray only */ }
        else if (c.surface === 3 || c.surface === 2) { if (sp > 6) this.emit(wx, y, wz, fx * sp * 0.4 + (R() - 0.5) * 3, 1.5 + R() * 1.5, fz * sp * 0.4 + (R() - 0.5) * 3, lum * (c.surface === 3 ? 0.75 : 0.42), lum * (c.surface === 3 ? 0.64 : 0.42), lum * (c.surface === 3 ? 0.46 : 0.24), 0.3, 0.5, 2.6, 0.9, -1.5); if (sp > 14 && wet < 0.3 && c.surface === 3) this.emit(wx, y + 0.3, wz, fx * sp * 0.18 + (R() - 0.5) * 4, 1.1 + R(), fz * sp * 0.18 + (R() - 0.5) * 4, lum * 0.72, lum * 0.62, lum * 0.47, 0.17, 1.3, 3.4, 2.8, 0.1); }
        else if (c.surface === 1 && sp > 30 && wet < 0.2 && R() < 0.5) this.emit(wx, y, wz, fx * sp * 0.3, 0.9 + R(), fz * sp * 0.3, lum * 0.7, lum * 0.66, lum * 0.58, 0.1, 0.4, 2.4, 0.8);
        else if (wet < 0.3 && (c.lockF || c.spinR || c.slip > 0.34) && sp > 5) this.emit(c.lockF ? c.x + fx * 1.8 + fz * side : wx, y, c.lockF ? c.z + fz * 1.8 - fx * side : wz, fx * sp * 0.25, 0.8, fz * sp * 0.25, lum, lum, lum, 0.22, 0.4, 2.8, 1.0);
        if ((c.brakeHeat || 0) > 0.86 && sp < 26 && wet < 0.4 && R() < 0.5) this.emit(c.x + fx * 1.8 + fz * side * 1.1, c.y + 0.35, c.z + fz * 1.8 - fx * side * 1.1, fx * sp * 0.5, 0.7 + R() * 0.5, fz * sp * 0.5, lum * 0.8, lum * 0.8, lum * 0.82, 0.13, 0.22, 1.0, 1.1, 0.4);        // hot brakes smoke once the air stops cooling them
        // plank sparks at speed, and from contact
        const spark = (c.hit > 3 ? 8 : sp > 78 && R() < 0.12 ? 3 : 0);
        for (let k = 0; k < spark; k++) this.emit(c.x - fx * 2.2, c.y + 0.08, c.z - fz * 2.2, fx * sp * 0.55 + (R() - 0.5) * 5, 1 + R() * 3, fz * sp * 0.55 + (R() - 0.5) * 5, 6, 2.6, 0.7, 1, 0.05, 0, 0.35 + R() * 0.3, -9);
      }
    }
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt; const t = clamp(this.life[i] / this.max[i], 0, 1), j = i * 3, k = 1 - Math.min(1, dt * 1.4);
      this.vel[j] *= k; this.vel[j + 2] *= k; this.vel[j + 1] += this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] += this.grow[i] * dt; this.col[i * 4 + 3] = this.a0[i] * t;
    }
    const at = this.points.geometry.attributes; at.position.needsUpdate = at.aCol.needsUpdate = at.aSize.needsUpdate = true;
    this.pMat.uniforms.uH.value = height * 0.5;
  }
}
