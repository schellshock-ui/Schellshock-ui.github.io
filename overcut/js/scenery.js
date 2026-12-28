// The safety car and the podium.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from './shared.js';
import { heightAt } from './track.js';
import { TEAMS } from './config.js';
import { suitMaterial, torso, leg, arm, loft, rod, merge } from './figures.js';
import { letteringTexture } from './car.js';

export class SafetyCar {
  constructor(scene) {
    const g = this.group = new THREE.Group(); g.visible = false; scene.add(g);
    const prof = (pts, w, bev) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) p.length === 2 ? s.lineTo(...p) : s.quadraticCurveTo(...p); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 14 }); e.translate(0, 0, -(w - bev * 2) / 2); e.rotateY(-Math.PI / 2); return e; };
    const paint = new THREE.MeshPhysicalMaterial({ color: 0xb9c0c6, metalness: 0.75, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }), glass = new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.2, roughness: 0.08, clearcoat: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.7 });
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return m; };
    add(prof([[-2.2, 0.28], [2.25, 0.24], [2.32, 0.5], [2.0, 0.72, 1.2, 0.82], [0.9, 0.86], [-1.9, 0.94], [-2.26, 0.9], [-2.3, 0.5]], 1.86, 0.12), paint);
    add(prof([[0.95, 0.8], [0.45, 1.12, 0.05, 1.22], [-0.6, 1.26, -1.1, 1.16], [-1.9, 0.92], [-1.9, 0.8]], 1.5, 0.16), glass);
    const wh = []; for (const x of [-0.86, 0.86]) for (const z of [-1.38, 1.42]) wh.push(new THREE.CylinderGeometry(0.35, 0.35, 0.28, 24).rotateZ(Math.PI / 2).translate(x, 0.35, z)); add(mergeGeometries(wh), dark);
    add(mergeGeometries([new THREE.BoxGeometry(1.7, 0.04, 0.3).translate(0, 1.16, -2.1), new THREE.BoxGeometry(0.05, 0.26, 0.12).translate(0.55, 1.03, -2.05), new THREE.BoxGeometry(0.05, 0.26, 0.12).translate(-0.55, 1.03, -2.05), new THREE.BoxGeometry(1.1, 0.07, 0.2).translate(0, 1.34, -0.3)]), dark);
    this.amber = [0, 1].map((k) => add(new THREE.BoxGeometry(0.46, 0.12, 0.2).translate(k ? 0.3 : -0.3, 1.43, -0.3), new THREE.MeshBasicMaterial({ color: 0x3a2200 })));
    this.tail = add(new THREE.BoxGeometry(1.6, 0.05, 0.04).translate(0, 0.78, -2.36), new THREE.MeshBasicMaterial({ color: 0x800000 }));
    const st = canvasTexture(512, 64, (c) => { c.clearRect(0, 0, 512, 64); c.fillStyle = '#111'; c.font = 'italic 900 50px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SAFETY CAR', 256, 34); });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.24).rotateY(s * Math.PI / 2).translate(s * 0.945, 0.62, -0.1), new THREE.MeshBasicMaterial({ map: st, transparent: true })); g.add(m); }
    this.away = 0;
  }
  update(sc, track, dt, time) {
    if (sc) { this.dist = sc.dist; this.u = sc.u; this.away = 4; } else if (this.away > 0) { this.away -= dt; this.dist += (this.u = Math.min(80, this.u + 12 * dt)) * dt; }
    this.group.visible = !!sc || this.away > 0; if (!this.group.visible) return;
    const s = ((this.dist % track.length) + track.length) % track.length, i = Math.floor(s / track.ds) % track.n, j = track.W(i + 1), f = s / track.ds - Math.floor(s / track.ds);
    const x = track.lx[i] + (track.lx[j] - track.lx[i]) * f, z = track.lz[i] + (track.lz[j] - track.lz[i]) * f;
    this.group.position.set(x, heightAt(x, z) + 0.03, z); this.group.rotation.y = Math.atan2(track.tx[i], track.tz[i]);
    const on = Math.sin(time * 14) > 0; this.amber[0].material.color.setRGB(on ? 9 : 0.2, on ? 4 : 0.1, 0); this.amber[1].material.color.setRGB(on ? 0.2 : 9, on ? 0.1 : 4, 0);
  }
}

// three drivers on the steps, dressed in their team colours
export class Podium {
  constructor(scene) { this.scene = scene; this.g = null; }
  show(top, custom, title) {
    this.hide(); const g = this.g = new THREE.Group(), std = (o) => new THREE.MeshStandardMaterial(o.map ? o : { emissive: o.color, emissiveIntensity: 0.32, ...o }); this.scene.add(g); /* stage lighting: a little self-glow */ this.arms = [];
    const add = (geo, mat, p = g) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
    add(new THREE.BoxGeometry(12, 0.3, 5).translate(0, 0.15, 0), std({ color: 0x16181c, roughness: 0.5 }));
    const back = canvasTexture(1024, 384, (c) => { c.fillStyle = '#d9dde2'; c.fillRect(0, 0, 1024, 384); c.fillStyle = '#38d6b4'; c.fillRect(0, 340, 1024, 10); c.fillStyle = '#10141b'; c.textAlign = 'center'; c.font = '900 84px Archivo,Arial'; c.fillText('OVERCUT', 512, 84); c.font = '600 32px Archivo,Arial'; c.fillStyle = '#4a5360'; c.fillText(title, 512, 130); }, { aniso: 8 });
    add(new THREE.BoxGeometry(12, 5, 0.2).translate(0, 2.8, -2.4), [0, 1, 2, 3, 4, 5].map((k) => (k === 4 ? std({ map: back, roughness: 0.6, emissive: 0xffffff, emissiveMap: back, emissiveIntensity: 0.4 }) : std({ color: 0x0c0f15 }))));
    [[0, 0, 1.3], [1, -2.6, 0.95], [2, 2.6, 0.65]].forEach(([k, x, h]) => {
      const c = top[k]; if (!c) return; const t = c.isPlayer && custom ? custom : TEAMS[c.team];
      const nt = canvasTexture(128, 128, (q) => { q.fillStyle = '#e9ebee'; q.fillRect(0, 0, 128, 128); q.fillStyle = '#101216'; q.font = 'italic 900 104px Archivo,Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(k + 1, 60, 70); });
      add(new THREE.BoxGeometry(2.4, h, 2).translate(x, 0.3 + h / 2, 0), [0, 1, 2, 3, 4, 5].map((f) => std(f === 4 ? { map: nt, roughness: 0.6 } : { color: 0xdfe2e6, roughness: 0.6 })));
      const m = new THREE.Group(); m.position.set(x, 0.3 + h, 0); g.add(m); const trim = std({ color: t.c3, roughness: 0.7 }), skin = std({ color: ['#c98e6b', '#e2b08c', '#8d5a3c'][c.id % 3], roughness: 0.55 });
      const suit = suitMaterial(), u = suit.userData.u, cc = new THREE.Color(t.c1), light = 0.2126 * cc.r + 0.7152 * cc.g + 0.0722 * cc.b > 0.32; u.uSuit.value.set(t.c1); u.uTrim.value.set(t.c3); u.uInk.value.set(light ? '#0b0c10' : '#ffffff'); u.uText.value = letteringTexture((t.mark || t.name.split(' ')[0]).toUpperCase(), c.number || 0, ''); suit.emissive.set(t.c1); suit.emissiveIntensity = 0.12;
      add(merge([...torso([0, 0.93, 0], [0, 1.4, 0.02], 18), ...leg([0.1, 0.92, 0], [0.12, 0.5, 0.04], [0.13, 0, 0]), ...leg([-0.1, 0.92, 0], [-0.12, 0.5, 0.05], [-0.14, 0, 0.03])]), suit, m);
      // head: neck, jaw, ears and nose, under a team cap
      const strip = (q) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('aPart'); q.deleteAttribute('uv'); return q; };
      add(mergeGeometries([strip(loft([[0, 1.42, 0.01, 0.058, 0.06], [0, 1.5, 0.015, 0.052, 0.055], [0, 1.535, 0.03, 0.06, 0.07], [0, 1.565, 0.035, 0.072, 0.09], [0, 1.62, 0.025, 0.08, 0.1], [0, 1.68, 0.015, 0.081, 0.1], [0, 1.73, 0.005, 0.068, 0.085], [0, 1.76, 0, 0.03, 0.04]], 0, 18)), ...[-1, 1].map((q) => strip(new THREE.SphereGeometry(0.02, 8, 6).scale(0.5, 1.3, 1).translate(q * 0.082, 1.635, 0.01))), strip(loft([[0, 1.655, 0.118, 0.008, 0.008], [0, 1.625, 0.132, 0.013, 0.012], [0, 1.612, 0.122, 0.015, 0.008]], 0, 8))]), skin, m);
      add(mergeGeometries([strip(loft([[0, 1.672, 0.012, 0.09, 0.11], [0, 1.72, 0.005, 0.087, 0.104], [0, 1.765, -0.002, 0.066, 0.078], [0, 1.785, -0.004, 0.012, 0.014]], 0, 18)), strip(new THREE.CylinderGeometry(0.075, 0.08, 0.012, 18, 1, false, -1.4, 2.8).scale(1, 1, 1.25).rotateX(0.14).translate(0, 1.676, 0.1))]), trim, m);
      for (const q of [-1, 1]) add(new THREE.SphereGeometry(0.0085, 8, 6).translate(q * 0.031, 1.643, 0.117), std({ color: 0x0d0a08, roughness: 0.2 }), m);
      for (const s of [1, -1]) { const a = new THREE.Group(); a.position.set(s * 0.19, 1.36, 0.02); m.add(a); add(merge(arm([0, 0, 0], [s * 0.05, 0.27, 0.05], [s * 0.01, 0.55, 0.07])), suit, a);
        if (s === 1) { const gold = std({ color: ['#ffc83a', '#cfd5da', '#c07a3e'][k], metalness: 0.95, roughness: 0.22 }), cup = new THREE.LatheGeometry([[0.065, 0], [0.07, 0.02], [0.022, 0.05], [0.018, 0.12], [0.05, 0.16], [0.088, 0.24], [0.1, 0.34], [0.094, 0.34], [0.08, 0.25], [0.01, 0.19]].map(([x, y]) => new THREE.Vector2(x * (k ? 0.85 : 1.1), y * (k ? 0.9 : 1.15))), 24); cup.translate(0, 0.58, 0.07); add(cup, gold, a); for (const q of [-1, 1]) add(new THREE.TorusGeometry(0.055, 0.009, 8, 16, 3.4).rotateZ(q > 0 ? -1.7 : 1.45).translate(q * 0.09 * (k ? 0.85 : 1.1), 0.58 + 0.27, 0.07), gold, a); }
        this.arms.push({ a, s, k }); }
    });
    g.position.set(40, 0.05, 0); g.rotation.y = -Math.PI / 2; this.t = 0;
  }
  update(dt) { if (!this.g) return; this.t += dt; for (const { a, s, k } of this.arms) a.rotation.z = -s * (0.32 + 0.28 * Math.sin(this.t * (5 - k * 0.7) + k)) * (s === 1 ? 0.6 : 1) - (s === -1 && k ? -1.2 : 0); }
  hide() { if (!this.g) return; this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); } }); this.g.removeFromParent(); this.g = null; }
}

