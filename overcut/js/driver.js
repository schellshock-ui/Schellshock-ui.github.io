// The driver: helmet, shoulders and arms in the cockpit, hands on a steering wheel with a working screen.
import * as THREE from 'three';
import { suitMaterial, helmet, loft, hand, box, rod, merge } from './figures.js';
import { canvasTexture, clamp } from './shared.js';

const HEAD = [0, 0.775, 0.2], AXLE = new THREE.Vector3(0, 0.625, 0.67), TILT = 0.38;
const BODY = merge([loft([[0, 0.36, 0.14, 0.17, 0.11], [0, 0.48, 0.12, 0.2, 0.125], [0, 0.575, 0.11, 0.205, 0.115], [0, 0.63, 0.12, 0.13, 0.09], [0, 0.67, 0.14, 0.066, 0.066]], 0, 14),
  loft([[0.095, 0.655, 0.06, 0.028, 0.055], [0.1, 0.61, 0.17, 0.03, 0.026], [0.1, 0.5, 0.262, 0.03, 0.012]], 1, 7), loft([[-0.095, 0.655, 0.06, 0.028, 0.055], [-0.1, 0.61, 0.17, 0.03, 0.026], [-0.1, 0.5, 0.262, 0.03, 0.012]], 1, 7)]);
const HELM = { hi: merge(helmet(0, 0, 0, 0.98, 26)), mid: merge(helmet(0, 0, 0, 0.98, 12)) };
const LIMB = loft([[0, 0, 0, 0.05], [0, 0.09, 0, 0.05], [0, 0.16, 0, 0.046], [0, 0.24, 0, 0.041], [0, 0.3, 0, 0.036]], 0, 10);
// the wheel: flat rectangle with grips, buttons, rotaries and shift lights
const WHEEL = merge([loft([[-0.075, 0.052, 0, 0.012, 0.01], [0, 0.058, 0, 0.012, 0.01], [0.075, 0.052, 0, 0.012, 0.01]], 1, 7), box(0.2, 0.105, 0.022, 0, 0, 0, 1), loft([[0.118, 0.066, 0, 0.018, 0.017], [0.134, 0.03, 0, 0.019, 0.018], [0.134, -0.03, 0, 0.019, 0.018], [0.112, -0.068, 0, 0.017, 0.016]], 1, 8), loft([[-0.118, 0.066, 0, 0.018, 0.017], [-0.134, 0.03, 0, 0.019, 0.018], [-0.134, -0.03, 0, 0.019, 0.018], [-0.112, -0.068, 0, 0.017, 0.016]], 1, 8), rod([0, 0, 0.01], [0, -0.03, 0.22], 0.024, 0.02, 1, 8),
  ...[[-0.085, 0.03], [0.085, 0.03], [-0.085, -0.005], [0.085, -0.005]].map(([x, y], i) => rod([x, y, -0.011], [x, y, -0.018], 0.008, 0.007, i % 2 ? 6 : 3, 8)), ...[-0.05, 0, 0.05].map((x) => rod([x, -0.04, -0.011], [x, -0.04, -0.021], 0.012, 0.01, 3, 10))]);
const GLOVES = merge([-1, 1].flatMap((s) => hand([s * 0.133, 0, -0.012], s).map((g) => g)));
const SCREEN = new THREE.PlaneGeometry(0.108, 0.06).rotateY(Math.PI).translate(0, 0.014, -0.0125);
let blankScreen = null;
const paintScreen = (c, d) => { const w = 256, h = 144; c.fillStyle = '#050708'; c.fillRect(0, 0, w, h); const n = Math.round(d.rev * 12); for (let i = 0; i < 12; i++) { c.fillStyle = i < n ? (i < 5 ? '#22e07a' : i < 9 ? '#ff2d2d' : '#5a7dff') : '#1a2022'; c.fillRect(10 + i * 20, 6, 15, 10); } c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 82px Archivo,Arial'; c.fillText(d.gear, 128, 74); c.font = '700 26px Archivo,Arial'; c.textAlign = 'left'; c.fillText(d.speed, 12, 46); c.fillStyle = d.gainCol; c.fillText(d.gain, 12, 84); c.textAlign = 'right'; c.fillStyle = '#ffd12e'; c.fillText('P' + d.pos, 244, 46); c.fillStyle = '#7fd8ff'; c.fillText(d.wear + '%', 244, 84); c.fillStyle = '#1a2022'; c.fillRect(12, 122, 232, 12); c.fillStyle = '#38d6b4'; c.fillRect(12, 122, 232 * d.bat, 12); };
const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Driver {
  constructor(full) {
    this.root = new THREE.Group(); this.full = full; this.mat = suitMaterial(); this.steer = 0; this.lx = 0; this.lz = 0;
    this.body = new THREE.Mesh(BODY, this.mat); this.head = new THREE.Group(); this.head.position.set(...HEAD); this.head.add(new THREE.Mesh(full ? HELM.hi : HELM.mid, this.mat)); this.root.add(this.body, this.head);
    if (!full) return;
    this.wheel = new THREE.Group(); this.wheel.position.copy(AXLE); this.wheel.rotation.order = 'XYZ'; this.spin = new THREE.Group(); this.wheel.rotation.x = TILT; this.wheel.add(this.spin);
    if (!blankScreen) blankScreen = canvasTexture(256, 144, (c) => paintScreen(c, { rev: 0.5, gear: '6', speed: '250', gain: '', gainCol: '#fff', pos: '', wear: 90, bat: 0.7 }));
    this.scr = new THREE.MeshBasicMaterial({ map: blankScreen }); this.spin.add(new THREE.Mesh(WHEEL, this.mat), new THREE.Mesh(GLOVES, this.mat), new THREE.Mesh(SCREEN, this.scr)); this.root.add(this.wheel);
    this.arms = [-1, 1].map((s) => { const up = new THREE.Mesh(LIMB, this.mat), fo = new THREE.Mesh(LIMB, this.mat); this.root.add(up, fo); return { s, up, fo }; });
  }
  paint(suit, trim, hel, text, ink) { const u = this.mat.userData.u; u.uSuit.value.set(suit); u.uTrim.value.set(trim); u.uHel.value.set(hel); if (text) u.uText.value = text; if (ink) u.uInk.value.set(ink); }
  _limb(m, a, b) { _d.subVectors(b, a); const l = _d.length(); m.position.copy(a); m.scale.set(1, l / 0.3, 1); m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / l)); }
  update(c, eye) {
    // the head is thrown about by the corner and the brakes, and looks into the turn
    this.lx += (clamp((c.ay || 0) * 0.0045, -0.16, 0.16) - this.lx) * 0.12; this.lz += (clamp(-(c.ax || 0) * 0.0032, -0.07, 0.14) - this.lz) * 0.12;
    this.steer += (clamp((c.steer || 0) * 6.2, -1.9, 1.9) - this.steer) * 0.35;
    this.head.rotation.set(this.lz, clamp((c.steer || 0) * 1.6, -0.35, 0.35), -this.lx); this.head.position.x = -this.lx * 0.18; this.head.visible = this.body.visible = !eye; if (!this.full) return;
    this.spin.rotation.z = -this.steer; this.wheel.updateMatrix(); this.spin.updateMatrix();
    for (const a of this.arms) { _h.set(a.s * 0.133, 0, -0.06).applyMatrix4(this.spin.matrix).applyMatrix4(this.wheel.matrix); _s.set(a.s * 0.19, 0.565, 0.13); _e.set(a.s * 0.255, 0.455, 0.4); _e.y += (_h.y - 0.62) * 0.4; this._limb(a.up, _s, _e); this._limb(a.fo, _e, _h); a.up.visible = !eye; }
  }
  // live data for the player's own screen
  screen(d) { if (!this.full) return; if (!this.cv) { this.cv = canvasTexture(256, 144, (c) => { this.ctx = c; }); this.scr.map = this.cv; this.scr.needsUpdate = true; } paintScreen(this.ctx, d); this.cv.needsUpdate = true; }
}
