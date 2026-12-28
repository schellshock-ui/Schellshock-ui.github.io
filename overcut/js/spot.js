// Making other cars easy to see: far-off rear lights that never shrink away, name tags on the cars ahead,
// and a spotter who warns about slow or stopped cars.
import * as THREE from 'three';
import { clamp, smooth, farScale } from './shared.js';
import { TEAMS } from './config.js';

const N = 20, _v = new THREE.Vector3();
const code = (n) => n.split(' ').pop().slice(0, 3).toUpperCase();

// a car the player could run into: stopped, wrecked or crawling compared with what this bit of track allows
export const isSlow = (c, track) => !c.removed && !c.inPit && !c.finished && (c.retired || c.u < Math.min(26, track.vt[c.idx] * 0.55));

export class Spotter {
  constructor(scene) {
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.siz = new Float32Array(N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 400 }, uDpr: { value: 1 } },
      vertexShader: 'attribute vec3 color; attribute vec2 siz; varying vec3 vC; uniform float uH; uniform float uDpr; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; vC = color; gl_PointSize = siz.y <= 0.0 ? 0.0 : max(siz.y * uDpr, siz.x * projectionMatrix[1][1] * uH * 0.5 / max(0.5, -m.z)); if (siz.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(vC * (a * a * 0.55 + smoothstep(0.42, 0.18, r)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const p = this.points = new THREE.Points(g, this.mat); p.frustumCulled = false; p.renderOrder = 30; scene.add(p);        // drawn after spray and smoke, so the lights shine through
    this.box = document.getElementById('tags'); this.tags = Array.from({ length: 4 }, () => { const e = document.createElement('div'); e.innerHTML = '<i></i><b></b><span></span>'; this.box.appendChild(e); return e; });
    this.warn = document.getElementById('spot'); this.warnId = -1; this.t = 0;
  }

  update(dt, race, camera, opt) {
    const p = race.player, tr = race.track, L = tr.length, T = this.t += dt, on = opt.active && !race.solo, W = innerWidth, H = innerHeight; const ahead = [];
    let danger = null, best = 1e9;
    for (let i = 0; i < N; i++) {
      const c = race.cars[i]; this.siz[i * 2 + 1] = 0; if (!c || c === p || c.removed || !opt.lights) continue;
      const dx = c.x - camera.position.x, dz = c.z - camera.position.z, d = Math.hypot(dx, dz), slow = race.state === 'race' && race.raceTime > 6 && isSlow(c, tr), fx = Math.sin(c.psi), fz = Math.cos(c.psi), behind = dx * fx + dz * fz > 0, S = behind && opt.active ? farScale(d) : 1, back = 2.72 * S + 0.12;
      if (slow) { const k = Math.sin(T * 15) > -0.2 ? 1 : 0.12; this._put(i, c.x, c.y + 1.5 + (c.hop || 0), c.z, 5 * k, 1.9 * k, 0.05, 0.9, 13); }                                          // amber hazard light, any direction
      else if (behind) { const f = smooth(14, 32, d) * (1 - smooth(420, 620, d)), b = 1 + (c.brake > 0.1 ? 1.6 : 0); if (f > 0.01) this._put(i, c.x - fx * back, c.y + 0.42 * S + (c.hop || 0), c.z - fz * back, 4.2 * f * b, 0.14 * f, 0.08 * f, 0.5 * (1 + (b - 1) * 0.3), 6.5 + (b - 1) * 2); }
      if (!on || c.inPit) continue; let rel = c.dist - p.dist; rel = ((rel % L) + L * 1.5) % L - L * 0.5; if (rel < 6) continue;
      if (rel < (slow ? 330 : 170)) ahead.push([rel, c, slow]);
      if (slow && rel < Math.max(90, (p.u - c.u) * 5) && rel < best && p.u > c.u + 6) { best = rel; danger = c; }
    }
    for (const k of ['position', 'color', 'siz']) this.geo.attributes[k].needsUpdate = true; this.mat.uniforms.uH.value = opt.h; this.mat.uniforms.uDpr.value = opt.h / H;

    // ---- tags: the nearest cars ahead, never on top of each other
    ahead.sort((a, b) => a[0] - b[0]); { const q = ahead.findIndex((a) => a[2]); if (q > 0) ahead.unshift(ahead.splice(q, 1)[0]); } let n = 0; const used = [];
    if (opt.tags) for (const [rel, c, slow] of ahead) {
      if (n >= 4) break; _v.set(c.x, c.y + 1.45 * farScale(rel) + (c.hop || 0), c.z).project(camera); if (_v.z > 1 || Math.abs(_v.x) > 0.96 || Math.abs(_v.y) > 0.95) continue;
      const x = (_v.x * 0.5 + 0.5) * W, hit = (Y) => used.some((q) => Math.abs(q[0] - x) < 100 && Math.abs(q[1] - Y) < 21); let y = (0.5 - _v.y * 0.5) * H, k = 0; while (hit(y) && k++ < 3) y -= 21; if (hit(y)) continue; used.push([x, y]);      // stack rather than overlap
      const e = this.tags[n++], ch = e.children, m = opt.metric ? `${Math.round(rel / 5) * 5} m` : `${Math.round(rel * 3.281 / 10) * 10} ft`; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; e.style.opacity = slow ? 1 : clamp(1.15 - rel / 260, 0.45, 1); e.className = slow ? 'slow on' : 'on';
      ch[0].style.background = TEAMS[c.team].c1; if (ch[1].textContent !== code(c.name)) ch[1].textContent = code(c.name); const t = slow ? `Slow ${m}` : m; if (ch[2].textContent !== t) ch[2].textContent = t;
    }
    for (; n < 4; n++) if (this.tags[n].className) this.tags[n].className = '';

    // ---- spotter: which side is clear
    if (danger) {
      const fx = Math.sin(p.psi), fz = Math.cos(p.psi), i = danger.idx, right = (tr.nx[i] * -tr.tz[i] + tr.nz[i] * tr.tx[i]) * danger.d;            // where it sits across the road, positive to the right
      const go = Math.abs(danger.d) > 9 ? '' : right > 0 ? 'left' : 'right', key = danger.id + go; const txt = go ? `Slow car ahead, keep ${go}` : 'Car stopped beside the track';
      if (this.warn.textContent !== txt) this.warn.textContent = txt; this.warn.className = 'on ' + go; if (this.warnId !== danger.id) { this.warnId = danger.id; this.off = 0; if (go && opt.beep) opt.beep(); } this.off = 0;
    } else if (this.warnId !== -1 && (this.off += dt) > 0.5) { this.warn.className = ''; this.warnId = -1; }
  }
  _put(i, x, y, z, r, g, b, size, px) { this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b; this.siz[i * 2] = size; this.siz[i * 2 + 1] = px; }
}
