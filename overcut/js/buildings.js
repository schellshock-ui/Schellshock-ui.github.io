// Architecture: the pit complex with real garages, race control, screens, bridge, paddock, and the Harbour skyline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floodify, canvasTexture, rng, U } from './shared.js';
import { TEAMS } from './config.js';
import { heightAt } from './track.js';
import { nearBanking } from './structures.js';

const Z0 = 21.9;                                   // garage door line
class Kit {                                                     // collects coloured boxes into one mesh
  constructor() { this.g = []; }
  put(g, color, k = 1) { const c = new THREE.Color(color).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(g.index ? g.toNonIndexed() : g); return this; }
  box(w, h, d, x, y, z, color, k) { return this.put(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, k); }
  cyl(r, h, x, y, z, color, seg = 14, r2 = r) { return this.put(new THREE.CylinderGeometry(r2, r, h, seg).translate(x, y + h / 2, z), color); }
  done() { return mergeGeometries(this.g); }
}

export function buildPits(track, add, std) {
  const R = rng(77), body = new Kit(), inside = new Kit(), glow = new Kit(), glass = [], signs = [];
  const x0 = -260, x1 = 260, bay = 50, D = 8;
  // ---- ground floor: ten team garages, each with three open doors and a lit interior
  for (let t = 0; t < 10; t++) {
    const cx = -225 + t * bay, T = TEAMS[t], c1 = T.c1, bright = new THREE.Color(c1).getHSL({}).l > 0.75 ? T.c2 : c1;
    body.box(2.2, 4.7, D, cx - 25 + 1.1, 0, Z0 + D / 2, '#cfd3d7');
    for (let k = 0; k < 3; k++) {
      const gx = cx - 15.6 + k * 15.6, w = 13.6;
      if (k < 2) body.box(2, 4.7, 1.1, gx + 7.8, 0, Z0 + 0.55, '#dfe2e5');
      inside.box(w, 0.04, D, gx, 0.03, Z0 + D / 2, '#8f959b');                                     // floor
      inside.box(w + 2, 4.7, 0.2, gx, 0, Z0 + D, '#e9ebee', 0.8); inside.box(w + 2, 1.1, 0.24, gx, 2.9, Z0 + D - 0.06, bright, 0.9);
      inside.box(w, 0.1, D, gx, 4.6, Z0 + D / 2, '#30343a');
      for (let q = -1; q < 2; q++) glow.box(0.16, 0.05, D - 1.6, gx + q * 4.2, 4.5, Z0 + D / 2, '#ffffff', 1.5);
      for (let q = 0; q < 3; q++) glow.box(1.25, 0.7, 0.06, gx - 3 + q * 3, 1.75, Z0 + D - 0.25, ['#2d7dd2', '#1c9a8a', '#2b5fb8'][q], 0.8);
      inside.box(8.6, 0.95, 0.75, gx, 0.05, Z0 + D - 0.55, '#24272c');                              // tool benches
      for (let q = 0; q < 4; q++) for (let h = 0; h < 3; h++) inside.cyl(0.35, 0.33, gx - 5.6 + (q % 2) * 0.78, 0.05 + h * 0.35, Z0 + 1.6 + (q >> 1) * 0.8, '#15161a', 16);
      inside.box(0.9, 1.25, 0.6, gx + 5.4, 0.05, Z0 + 2, bright, 0.8); inside.box(0.9, 1.25, 0.6, gx + 5.4, 0.05, Z0 + 3.2, '#d8dbdf', 0.8);
      for (let q = 0; q < 5; q++) inside.box(0.8, 0.03, 0.03, gx + 5.4, 0.2 + q * 0.22, Z0 + 1.68, '#aeb5bb');      // drawers
      for (let q = 0; q < 4; q++) for (let h = 0; h < 3; h++) inside.put(new THREE.TorusGeometry(0.27, 0.022, 5, 18).rotateX(Math.PI / 2).translate(gx - 5.6 + (q % 2) * 0.78, 0.385 + h * 0.35, Z0 + 1.6 + (q >> 1) * 0.8), ['#e8262a', '#ffd12e', '#f2f2f2'][(q + k) % 3]);
      inside.box(3.4, 0.05, 0.5, gx, 3.55, Z0 + 2.4, '#3b4148'); for (let q = 0; q < 6; q++) inside.box(0.05, 0.5, 0.05, gx - 1.5 + q * 0.6, 3.05, Z0 + 2.4, bright, 0.8);      // air line rail
    }
    signs.push([cx, t]);
  }
  body.box(2.4, 4.7, D, x1 - 9, 0, Z0 + D / 2, '#cfd3d7'); body.box(6, 4.7, D, x1 - 4, 0, Z0 + D / 2, '#c5cace'); body.box(10, 4.7, D, x0 + 5, 0, Z0 + D / 2, '#c5cace');
  // ---- sign band, balcony slab, railing
  body.box(520, 1.5, 9, 0, 4.7, Z0 + 4.4, '#e6e8ea'); body.box(524, 0.35, 11.6, 0, 6.2, Z0 + 3.2, '#f2f3f4'); glow.box(522, 0.06, 0.1, 0, 6.14, Z0 - 2.5, '#fff1d8', 2.2);
  for (let x = x0; x <= x1; x += 2.6) body.box(0.05, 1.05, 0.05, x, 6.55, Z0 - 2.4, '#9aa1a8'); body.box(520, 0.06, 0.08, 0, 7.6, Z0 - 2.4, '#b9c0c6'); body.box(520, 0.03, 0.04, 0, 7.15, Z0 - 2.4, '#b9c0c6');
  for (let i = 0; i < 130; i++) { const x = x0 + 8 + R() * 504, z = Z0 - 1.6 + R() * 1.6, c = ['#d8dce0', '#2b3a55', '#b5262a', '#e4b23a', '#2f7d5b', '#1e2024'][Math.floor(R() * 6)]; body.box(0.4, 0.7, 0.24, x, 7.0, z, c).put(new THREE.SphereGeometry(0.13, 8, 6).translate(x, 7.86, z), '#c08d6d').box(0.3, 0.5, 0.2, x, 6.55, z, '#22252b'); }   // guests
  // ---- hospitality floors: glass walls with fins, stepped roof on slender columns
  const curtain = (xa, xb, y, h, z) => { const g = new THREE.PlaneGeometry(xb - xa, h).rotateY(Math.PI).translate((xa + xb) / 2, y + h / 2, z), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * (xb - xa) / 32, uv.getY(i) * h / 16); glass.push(g); for (let x = xa; x <= xb + 0.01; x += 4) body.box(0.12, h, 0.35, x, y, z - 0.16, '#d9dde0'); };
  curtain(-250, 250, 6.55, 4.3, Z0 + 1.6); body.box(504, 0.5, 11, 0, 10.85, Z0 + 6.4, '#eceef0'); body.box(500, 4.3, 7, 0, 6.55, Z0 + 5.4, '#6d747b');
  curtain(-120, 120, 11.35, 4.2, Z0 + 3.6); body.box(240, 4.2, 6, 0, 11.35, Z0 + 7, '#6d747b');
  for (let s = -1; s < 2; s += 2) for (let k = 0; k < 9; k++) body.box(9, 0.7, 5, s * (134 + k * 13), 11.35, Z0 + 7, '#dfe3e6');
  const roof = (w, x, y, dz) => { body.put(new THREE.BoxGeometry(w, 0.28, 17).rotateX(-0.055).translate(x, y, Z0 + dz), '#f4f5f6'); body.put(new THREE.BoxGeometry(w - 1, 0.1, 16.4).rotateX(-0.055).translate(x, y - 0.22, Z0 + dz), '#8d949b'); glow.put(new THREE.BoxGeometry(w - 0.6, 0.07, 0.1).translate(x, y - 0.62, Z0 + dz - 8.4), '#fff1d8', 2.4); };
  roof(262, 0, 16.6, 4.6); for (let x = -126; x <= 126; x += 14) { body.put(new THREE.CylinderGeometry(0.11, 0.11, 9.6, 8).rotateX(0.17).translate(x, 11.3, Z0 - 2.2), '#eef0f2'); }
  // ---- race control tower at the end of the pits
  const tx = 285, tz = Z0 + 6; body.cyl(4.2, 22, tx, 0, tz, '#e8eaec', 28); body.cyl(6.6, 0.5, tx, 21.5, tz, '#f5f6f7', 32, 7.4); body.cyl(8, 0.6, tx, 26.6, tz, '#f5f6f7', 32, 7.2); body.cyl(0.14, 9, tx, 27, tz, '#c9ced3', 8);
  { const g = new THREE.CylinderGeometry(7.3, 6.7, 4.6, 32, 1, true).translate(tx, 24.3, tz), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * 0.28); glass.push(g); }
  glow.put(new THREE.TorusGeometry(7.45, 0.06, 6, 48).rotateX(Math.PI / 2).translate(tx, 21.45, tz), '#ff3a2a', 3); glow.put(new THREE.TorusGeometry(8.0, 0.05, 6, 48).rotateX(Math.PI / 2).translate(tx, 26.6, tz), '#fff1d8', 2.4);
  // ---- pit wall stands with monitors
  for (let t = 0; t < 10; t++) { const cx = -225 + t * bay, c = TEAMS[t].c1; body.box(7.5, 0.12, 0.95, cx, 1.35, 9.35, '#22252a').box(7.5, 1.3, 0.1, cx, 0, 9.75, c).box(8, 0.12, 1.7, cx, 3.5, 9.5, c); for (const s of [-3.7, 3.7]) body.box(0.12, 3.5, 0.12, cx + s, 0, 9.7, '#3a3f45'); for (let q = 0; q < 5; q++) glow.box(1.1, 0.55, 0.05, cx - 2.7 + q * 1.35, 1.95, 9.05, ['#2d7dd2', '#1f8f6b', '#304f9e'][q % 3], 0.9); }
  // ---- overhead booms carrying air lines and the release light, one per box
  for (let t = 0; t < 10; t++) { const bx = -225 + t * bay; for (const o of [4.75, 1.8, -1.8]) { body.box(0.13, 0.13, 6.6, bx + o, 3.05, Z0 - 3.2, '#3a4047'); } body.box(6.8, 0.1, 0.1, bx + 1.4, 3.06, 17.6, '#3a4047').box(0.05, 0.85, 0.05, bx + 4.75, 2.2, 17.6, '#3a4047'); }
  // ---- painted pit boxes and speed limit boards
  { const pt = canvasTexture(1024, 2560, (c) => { c.clearRect(0, 0, 1024, 2560); TEAMS.forEach((T, t) => { const y = t * 256; c.globalAlpha = 0.92; c.fillStyle = T.c1; c.fillRect(40, y + 170, 944, 66); c.fillStyle = T.c3; c.fillRect(40, y + 160, 944, 10); const col = new THREE.Color(T.c1); c.fillStyle = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b > 0.32 ? '#0b0c10' : '#fff'; c.font = 'italic 900 48px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(T.name.toUpperCase(), 512, y + 205); c.strokeStyle = '#f4f4f0'; c.lineWidth = 9; c.strokeRect(120, y + 20, 784, 128); c.fillStyle = '#ffd23c'; for (const x of [262, 716]) for (const v of [6, 140]) c.fillRect(x - 5, y + v, 78, 14); c.fillStyle = '#f4f4f0'; c.fillRect(902, y + 20, 26, 128); c.globalAlpha = 0.16; c.fillStyle = '#000'; for (let q = 0; q < 26; q++) c.fillRect(180 + R() * 600, y + 44 + (q % 2) * 66 + R() * 14, 60 + R() * 160, 5); }); }, { aniso: 8 });
    const gs = TEAMS.map((_, t) => { const g = new THREE.PlaneGeometry(9.4, 4.9).rotateX(-Math.PI / 2).rotateY(0).translate(-225 + t * bay, 0.052, 18.35), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (t + 1 - uv.getY(i)) / 10); return g; });
    const m = floodify(std({ map: pt, transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { constant: 0.55, key: 'boxes' }); add(mergeGeometries(gs), m, { receive: true });
    const sb = canvasTexture(256, 256, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(128, 128, 122, 0, 7); c.fill(); c.strokeStyle = '#e01b1b'; c.lineWidth = 26; c.beginPath(); c.arc(128, 128, 106, 0, 7); c.stroke(); c.fillStyle = '#111'; c.font = '900 118px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('80', 128, 136); });
    add(mergeGeometries([8.9, 21.2].map((z) => new THREE.CircleGeometry(0.62, 28).rotateY(-Math.PI / 2).translate(-268, 2.4, z))), new THREE.MeshBasicMaterial({ map: sb, side: THREE.DoubleSide }), { receive: false }); for (const z of [8.9, 21.2]) body.box(0.1, 1.9, 0.1, -267.9, 0, z, '#6d767b'); }
  // ---- footbridge over the main straight
  for (const z of [-13.2, 12.2]) body.box(2.6, 9, 1, 168, 0, z > 0 ? 10.1 : z, '#d4d8db'); body.box(4.2, 0.4, 25, 168, 8.6, -1.5, '#eceef0').box(4.4, 0.25, 25.4, 168, 11.4, -1.5, '#f3f4f5'); glow.box(0.08, 0.08, 24.6, 165.85, 8.56, -1.5, '#fff1d8', 2.2).box(0.08, 0.08, 24.6, 170.15, 8.56, -1.5, '#fff1d8', 2.2);
  // ---- paddock: motorhomes and transporters behind the pits
  for (let t = 0; t < 10; t++) { const cx = -225 + t * bay, T = TEAMS[t], z = Z0 + 27; body.box(17, 6.4, 9, cx - 9, 0, z, '#eef0f1').box(17.2, 1.3, 9.2, cx - 9, 4.6, z, T.c1).box(17, 0.3, 11, cx - 9, 6.4, z - 0.6, T.c3); for (let q = 0; q < 2; q++) body.box(3, 3.6, 13.6, cx + 7 + q * 5, 0.7, z + 1, T.c1).box(3.02, 0.5, 13.62, cx + 7 + q * 5, 2.2, z + 1, T.c3).box(2.8, 2.7, 2.4, cx + 7 + q * 5, 0.5, z - 7.2, T.c2).box(2.4, 0.7, 12, cx + 7 + q * 5, 0, z + 0.6, '#17181b'); }

  add(body.done(), floodify(std({ vertexColors: true, roughness: 0.62 }), { constant: 0.4, key: 'arch' }), { cast: true });
  track.garageMat = std({ vertexColors: true, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.25 });
  track.garageMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor;'); };
  add(inside.done(), track.garageMat);
  track.stripMat = new THREE.MeshBasicMaterial({ vertexColors: true }); add(glow.done(), track.stripMat, { receive: false });

  // ---- glass: dark and mirror-like by day, warm rooms by night
  const rooms = canvasTexture(1024, 512, (c) => { c.fillStyle = '#04060a'; c.fillRect(0, 0, 1024, 512); for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { if (R() < 0.18) continue; const g = c.createLinearGradient(0, y * 128, 0, y * 128 + 128), w = 0.55 + R() * 0.45; g.addColorStop(0, `rgba(255,${214 + R() * 24 | 0},${150 + R() * 60 | 0},${w})`); g.addColorStop(1, `rgba(150,96,46,${w * 0.75})`); c.fillStyle = g; c.fillRect(x * 128 + 5, y * 128 + 6, 118, 116); c.fillStyle = 'rgba(20,12,8,.75)'; for (let p = 0; p < 4; p++) { const px = x * 128 + 14 + R() * 92, h = 38 + R() * 14; c.fillRect(px, y * 128 + 122 - h, 9, h); c.beginPath(); c.arc(px + 4.5, y * 128 + 118 - h, 5, 0, 7); c.fill(); } } }, { aniso: 8 });
  const gm = track.glassMat = std({ color: 0x64748a, roughness: 0.06, metalness: 0.9, emissive: 0xffffff, emissiveMap: rooms, emissiveIntensity: 0.05 }); track.shiny.push(gm); add(mergeGeometries(glass.map((g) => (g.index ? g.toNonIndexed() : g))), gm);

  // ---- team names over the garages
  const st = canvasTexture(2048, 1280, (c) => { TEAMS.forEach((T, t) => { const y = t * 128; c.fillStyle = T.c1; c.fillRect(0, y, 2048, 128); c.fillStyle = T.c3; c.fillRect(0, y + 118, 2048, 10); const col = new THREE.Color(T.c1); c.fillStyle = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b > 0.32 ? '#0b0c10' : '#ffffff'; c.font = 'italic 900 84px Archivo,Arial'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(T.name.toUpperCase(), 1024, y + 62); }); }, { aniso: 8 });
  const sg = signs.map(([x, t]) => { const g = new THREE.PlaneGeometry(46, 1.36).rotateY(Math.PI).translate(x, 5.44, Z0 - 0.12), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (t + 1 - uv.getY(i)) / 10); return g; });
  track.pitMat = floodify(std({ map: st, roughness: 0.4, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0 }), { constant: 0.4 }); add(mergeGeometries(sg), track.pitMat);

  // ---- giant screens showing the live running order
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; track.screen = { cv, tex, t: 0 };
  const sm = track.screenMat = new THREE.MeshBasicMaterial({ map: tex }); const frame = new Kit(), faces = [];
  const screen = (x, z, yaw, w = 14, y = 7) => { const h = w * 9 / 16, b = heightAt(x, z), M = (g) => g.rotateY(yaw).translate(x, b, z); faces.push(M(new THREE.PlaneGeometry(w, h).translate(0, y + h / 2, 0.42))); frame.put(M(new THREE.BoxGeometry(w + 0.7, h + 0.7, 0.8).translate(0, y + h / 2, 0)), '#15181c'); for (const s of [-1, 1]) frame.put(M(new THREE.BoxGeometry(0.5, y, 0.5).translate(s * w * 0.32, y / 2, 0)), '#4b5157'); };
  screen(-168, Z0 + 12, Math.PI, 15, 13); screen(196, Z0 + 12, Math.PI, 15, 13);
  for (const f of [0.3, 0.56, 0.8]) { const i = Math.round(track.n * f), d = track.wl[i] + 16; const x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d; if (Math.hypot(x, z - 40) > 120 && !(track.theme.sea && track.seaAt(x, z) > 0.05) && !track.brg[i] && !track.tun[i]) screen(x, z, Math.atan2(-track.nx[i], -track.nz[i]), 13, 5); }
  add(frame.done(), std({ vertexColors: true, roughness: 0.6 }), { cast: true }); add(mergeGeometries(faces), sm, { receive: false });
}

export function drawScreens(track, race, name) {
  const s = track.screen; if (!s) return; const c = s.cv.getContext('2d'); c.fillStyle = '#0a1517'; c.fillRect(0, 0, 640, 360); c.fillStyle = '#38d6b4'; c.fillRect(0, 0, 640, 8); c.fillStyle = '#fff'; c.font = '800 30px Archivo,Arial'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('OVERCUT', 22, 36);
  c.font = '700 22px Archivo,Arial'; c.textAlign = 'right'; c.fillStyle = '#aab3bd'; c.fillText(race.solo ? name : `LAP ${Math.max(1, Math.min(race.laps, race.order[0].lap + 1))} / ${race.laps}`, 618, 36);
  race.order.slice(0, 7).forEach((o, i) => { const y = 82 + i * 40, L = race.order[0]; c.fillStyle = i % 2 ? '#12262a' : '#0e1f22'; c.fillRect(14, y - 18, 612, 37); c.fillStyle = TEAMS[o.team].c1; c.fillRect(66, y - 13, 7, 27); c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText(i + 1, 52, y + 1); c.textAlign = 'left'; c.fillText(o.name === 'YOU' ? 'YOU' : o.name.toUpperCase(), 88, y + 1); c.textAlign = 'right'; c.fillStyle = '#c2cad3'; c.fillText(i ? '+' + Math.max(0, (L.dist - o.dist) / Math.max(30, o.u)).toFixed(1) : 'LEADER', 612, y + 1); });
  s.tex.needsUpdate = true;
}

// ---- Harbour: a lit city around the circuit, with a big wheel
export function buildSkyline(track, add, std) {
  const R = rng(5), facade = [], tops = new Kit(), tile = 256;
  const rivT = track.theme.city === 'riviera', W = canvasTexture(tile * 2, tile * 2, (c) => { c.scale(2, 2); if (rivT) { c.fillStyle = '#e4e0d8'; c.fillRect(0, 0, tile, tile); for (let y = 0; y < 16; y++) { c.fillStyle = 'rgba(120,100,80,.25)'; c.fillRect(0, y * 16 + 15, tile, 1); for (let x = 0; x < 16; x++) { const q = x * 16, v = y * 16; if (x % 4 === 3) continue; c.fillStyle = '#2c343c'; c.fillRect(q + 5, v + 3, 6, 10); c.fillStyle = 'rgba(190,215,235,.5)'; c.fillRect(q + 5, v + 3, 6, 3); c.fillStyle = x % 8 < 4 ? '#5d7f77' : '#7c8f9a'; c.fillRect(q + 2, v + 3, 2.6, 10); c.fillRect(q + 11.4, v + 3, 2.6, 10); if (y % 2) { c.fillStyle = 'rgba(30,30,34,.75)'; c.fillRect(q + 1, v + 10, 14, 0.8); for (let b = 0; b < 7; b++) c.fillRect(q + 1.5 + b * 2, v + 10, 0.5, 4); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(q + 1, v + 14, 14, 1.4); } } } return; } c.fillStyle = '#7d8791'; c.fillRect(0, 0, tile, tile); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const k = 40 + R() * 40; c.fillStyle = `rgb(${k * 0.7 | 0},${k * 0.95 | 0},${k * 1.25 | 0})`; c.fillRect(x * 16 + 2, y * 16 + 3, 12, 10); } }, { aniso: 8 });
  const E = canvasTexture(tile, tile, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, tile, tile); for (let y = 0; y < 16; y++) { const off = R() < 0.2; for (let x = 0; x < 16; x++) if (!off && R() < 0.34) { const w = R(); c.fillStyle = w < 0.65 ? `rgba(255,${190 + R() * 40 | 0},${110 + R() * 50 | 0},${0.4 + R() * 0.6})` : `rgba(190,215,255,${0.4 + R() * 0.5})`; c.fillRect(x * 16 + 2, y * 16 + 3, 12, 10); } } }, { aniso: 8 });
  const clear = (x, z) => { let m = 1e9; for (let i = 0; i < track.n; i += 8) m = Math.min(m, Math.hypot(x - track.px[i], z - track.pz[i])); return m; };
  const kind = track.theme.city, riv = kind === 'riviera', neon = kind === 'neon', near = kind !== 'far', spec = [], PAST = ['#e9d2ae', '#e6b48c', '#f0e2c8', '#d99a7a', '#efd9d0', '#e8c98a', '#dfe3da', '#c98a6a'];
  if (near) for (const sd of [1, -1]) for (let i = 0; i < track.n; i += 13) {      // street canyon: blocks of flats lining the circuit
    const dp = 14 + R() * 5, w = 20 + R() * 5, d = sd * ((sd > 0 ? track.wl[i] : track.wr[i]) + 9.5 + dp / 2), x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d; if (z < 92 && Math.abs(x) < 480 && z > -60) continue; if (clear(x, z) < dp / 2 + 14.5 || spec.some((q) => Math.hypot(q[0] - x, q[1] - z) < 19)) continue; if (track.seaAt(x, z) > 0.02 || [12, 26, 42].some((q) => track.seaAt(x + track.nx[i] * sd * q, z + track.nz[i] * sd * q) > 0.3)) continue; spec.push([x, z, w, dp, riv ? 11 + R() * 13 : neon ? 22 + R() * R() * 70 : 13 + R() * 26, Math.atan2(track.nx[i], track.nz[i])]);
  }
  if (track.span.tunnel) { const [a, b] = track.span.tunnel, L = b - a; for (const f of [0.14, 0.32, 0.5, 0.68, 0.86]) { const i = Math.round(a + L * f); spec.push([track.px[i] - track.nx[i] * 3.5, track.pz[i] - track.nz[i] * 3.5, L * track.ds * 0.17, 11, 13 + 7 * Math.sin(f * 3.14), Math.atan2(track.nx[i], track.nz[i]), heightAt(track.px[i], track.pz[i]) + 7.3]); } }
  let n = 0; for (let k = 0; k < (riv ? 9000 : 4000) + spec.length && (n < (riv ? 460 : 230) || k < spec.length); k++) {
    const S = spec[k];
    const a = R() * 6.283, r = 360 + Math.pow(R(), 0.7) * 760, x = S ? S[0] : riv ? -760 + R() * 1500 : -30 + Math.cos(a) * r * 1.25, z = S ? S[1] : riv ? 110 + Math.pow(R(), 1.2) * 640 : 190 + Math.sin(a) * r, d = clear(x, z); if (!S && riv && (z < 60 || track.seaAt(x, z) > 0.02)) continue; if (!S && (d < (riv ? 30 : 95) || spec.some((q) => Math.hypot(q[0] - x, q[1] - z) < (riv ? 25 : 36)))) continue; n++;
    const close = d < 200, h = S ? S[4] : riv ? 10 + R() * 17 + (R() < 0.06 ? 34 : 0) : close ? 16 + R() * 34 : 30 + Math.pow(R(), 2.2) * 170, w = S ? S[2] : 16 + R() * 22, dp = S ? S[3] : 16 + R() * 22, y = S && S[6] !== undefined ? S[6] : heightAt(x, z) - (riv ? 4 : 2), yaw = S ? S[5] : Math.round(R() * 3) * 0.35;
    const seg = (w, h, dp, y) => { const g = new THREE.BoxGeometry(w, h, dp), uv = g.attributes.uv, ou = R(), ov = R(), f = Math.floor; for (let i = 0; i < 24; i++) { const face = i >> 2, ww = face < 2 ? dp : w; if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, f(ou * 16) / 16 + uv.getX(i) * Math.round(ww / 2.4) / 16, f(ov * 16) / 16 + uv.getY(i) * Math.round(h / 3) / 16); } const t = 0.65 + R() * 0.6, col = new Float32Array(72), pc = new THREE.Color(PAST[Math.floor(R() * PAST.length)]), rf = R() < 0.6; for (let i = 0; i < 24; i++) col.set(riv ? (i >> 2) === 2 && rf ? [0.62, 0.24, 0.13] : [pc.r * 1.25, pc.g * 1.25, pc.b * 1.25] : [t * (0.95 + R() * 0.02), t * 0.97, t], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.rotateY(yaw); g.translate(x, y + h / 2, z); facade.push(g); };
    seg(w, h, dp, y); if (h > 70) { seg(w * 0.72, h * 0.22, dp * 0.72, y + h); tops.box(0.6, 16, 0.6, x, y + h * 1.22, z, '#ff2a1c', 2.2); } else if (!riv) tops.box(w * 0.4, 0.3, dp * 0.4, x, y + h + 0.1, z, '#ffd9a0', 0.4);
  }
  track.cityMat = std({ map: W, vertexColors: true, roughness: 0.45, metalness: 0.25, emissive: 0xffffff, emissiveMap: E, emissiveIntensity: 0 }); add(mergeGeometries(facade), track.cityMat, { receive: false });
  // the big wheel
  if (!near || neon) {
  const wx = neon ? 60 : 330, wz = neon ? 300 : 470, rr = neon ? 46 : 34, g = new Kit(), base = heightAt(wx, wz); for (const s of [-2, 2]) { g.put(new THREE.TorusGeometry(rr, 0.35, 6, 72).translate(0, 0, s), '#cfe4ff', 2); for (let k = 0; k < 24; k++) g.put(new THREE.BoxGeometry(0.16, rr, 0.16).translate(0, rr / 2, 0).rotateZ(k / 24 * 6.283).translate(0, 0, s), k % 2 ? '#5b8dff' : '#ff4f9a', 1.1); }
  for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; g.put(new THREE.SphereGeometry(1.5, 10, 8).translate(Math.sin(a) * rr, Math.cos(a) * rr - 1.6, 0), '#fff0c8', 1.4); }
  const m = add(g.done(), new THREE.MeshBasicMaterial({ vertexColors: true }), { receive: false }); m.matrixAutoUpdate = true; m.position.set(wx, base + rr + 7, wz); m.rotation.y = 0.5; track.wheelMesh = m; track.wheelMat = m.material;
  const legs = new Kit(); for (const s of [-1, 1]) legs.put(new THREE.CylinderGeometry(0.5, 0.8, rr + 9, 8).rotateZ(s * 0.3).translate(wx + s * 6, base + rr / 2 + 2, wz), '#c9d0d6'); add(legs.done(), std({ vertexColors: true, roughness: 0.5, metalness: 0.5 }));
  } else track.wheelMesh = track.wheelMat = null;
  track.topsMat = new THREE.MeshBasicMaterial({ vertexColors: true }); if (tops.g.length) add(tops.done(), track.topsMat, { receive: false });
}

// ---- trees built from many small leaf sprays around a trunk, shaded as one soft crown
export function buildTrees(track, group, quality) {
  const R = rng(11), leaf = canvasTexture(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512); const T = rng(4); c.translate(256, 256);
    for (let b = 0; b < 26; b++) { const a = b / 26 * 6.283 + T() * 0.3, L = 120 + T() * 112; c.strokeStyle = '#4a3b28'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L * 0.8, Math.sin(a) * L * 0.8); c.stroke();
      for (let i = 0; i < 46; i++) { const t = 0.12 + T() * 0.88, sp = (T() - 0.5) * 62 * (1.1 - t * 0.5), x = Math.cos(a) * L * t - Math.sin(a) * sp, y = Math.sin(a) * L * t + Math.cos(a) * sp, k = 0.55 + T() * 0.6; c.fillStyle = `rgb(${112 * k | 0},${138 * k | 0},${62 * k | 0})`; c.save(); c.translate(x, y); c.rotate(T() * 6.283); c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(0, -5.5, 10, 0); c.quadraticCurveTo(0, 5.5, -10, 0); c.fill(); c.restore(); } }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 });
  const pos = [], nor = [], uv = [], col = [], idx = [], trunks = new Kit(), E = new THREE.Euler(), Q = new THREE.Quaternion(), v = new THREE.Vector3(), C = new THREE.Color();
  const far = (x, z) => { let m = 1e9; for (let i = 0; i < track.n; i += 6) { const d = Math.hypot(x - track.px[i], z - track.pz[i]) - Math.max(track.wl[i], track.wr[i]); if (d < m) m = d; } return m; };
  const tree = (x, z, d) => {
    const y = heightAt(x, z) - 0.2, tall = R() < (track.theme.alpine ? 0.8 : 0.3), h = (tall ? 13 : 9) + R() * 6, rx = tall ? 1.9 + R() : 3.1 + R() * 1.8, ry = h * (tall ? 0.42 : 0.34), cy = y + h - ry, near = d < (track.theme.alpine ? 34 : 60), n = near ? 20 : 11;
    C.setHSL(0.2 + R() * 0.1, 0.26 + R() * 0.2, 0.42 + R() * 0.16);
    for (let k = 0; k < n; k++) {
      const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u), rr = (0.45 + R() * 0.5) * (tall && track.theme.alpine ? 1.45 - (u + 1) * 0.6 : 1), ox = Math.cos(a) * q, oz = Math.sin(a) * q, px = ox * rx * rr, py = u * ry * rr, pz = oz * rx * rr, s = (near ? 1.5 : 2) + R() * 1.1 + rx * 0.22;
      Q.setFromEuler(E.set((R() - 0.5) * 1.5, R() * 6.283, R() * 6.283)); const b = pos.length / 3, shade = 0.5 + 0.5 * ((u * rr + 1) / 2) + (rr - 0.5) * 0.35;
      for (const [cx, cz, U0, V0] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { v.set(cx * s, cz * s, 0).applyQuaternion(Q); const X = px + v.x, Y = py + v.y, Z = pz + v.z; pos.push(x + X, cy + Y, z + Z); const l = Math.hypot(X / rx, Y / ry + 0.35, Z / rx) || 1; nor.push(X / rx / l, (Y / ry + 0.35) / l, Z / rx / l); uv.push(U0, V0); col.push(C.r * shade * 1.7, C.g * shade * 1.7, C.b * shade * 1.7); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    trunks.put(new THREE.CylinderGeometry(0.1, 0.24, h - ry, 5, 1, true).translate(x, y + (h - ry) / 2, z), '#4c3d2c');
  };
  let count = 0; const max = (quality.tufts ? 1500 : 850) * track.theme.trees;
  for (let k = 0; k < 16000 && count < max; k++) {
    const x = -820 + R() * 1640, z = -260 + R() * 900; if (z < 74 && z > -62 && Math.abs(x) < 470) continue; const d = far(x, z); if (d < 17 || d > 170) continue;
    if (nearBanking(track, x, z)) continue; const patch = Math.sin(x * 0.013 + 1.1) * Math.sin(z * 0.017 + 0.4) + Math.sin(x * 0.031 + z * 0.023) * 0.5; if ((patch < (track.theme.alpine ? -0.7 : -0.15) && R() < 0.9) || (d < 32 && R() < 0.6)) continue; tree(x, z, d); count++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ map: leaf, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, alphaToCoverage: quality.msaa > 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += vec2(sin(uTime * 1.3 + position.x * 0.2 + position.y * 0.3), cos(uTime * 1.1 + position.z * 0.2)) * 0.07;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  const mesh = new THREE.Mesh(g, floodify(m, { constant: 0.1, key: 'leaf' })); mesh.matrixAutoUpdate = false; mesh.receiveShadow = false; group.add(mesh);
  const tm = new THREE.Mesh(trunks.done(), floodify(new THREE.MeshLambertMaterial({ vertexColors: true }), { constant: 0.1, key: 'trunk' })); tm.matrixAutoUpdate = false; group.add(tm);
}

// ---- desert: date palms in loose groups, and rocks
export function buildPalms(track, add, std) {
  const R = rng(31), k = new Kit(), rocks = new Kit(), far = (x, z) => { let m = 1e9; for (let i = 0; i < track.n; i += 5) m = Math.min(m, Math.hypot(x - track.px[i], z - track.pz[i]) - Math.max(track.wl[i], track.wr[i])); return m; };
  const frond = (len) => { const p = [], N = 6; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, y = (t) => t * 0.9 - t * t * 2.1, w = (t) => 0.42 * Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) + 0.03; for (const s of [-1, 1]) p.push(0, y(a) * len * 0.42, a * len, s * w(a), y(a) * len * 0.42 - 0.2, a * len, 0, y(b) * len * 0.42, b * len, s * w(a), y(a) * len * 0.42 - 0.2, a * len, s * w(b), y(b) * len * 0.42 - 0.2, b * len, 0, y(b) * len * 0.42, b * len); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3); return g; };
  let c = 0; for (let t = 0; t < (track.theme.dunes ? 9000 : 30000) && c < 210 * track.theme.palms; t++) {
    const x = -820 + R() * 1640, z = -190 + R() * 800; if (z < 92 && z > -62 && Math.abs(x) < 480) continue; const d = far(x, z); if (track.seaAt(x, z) > 0.02) continue; if (d < (track.theme.dunes ? 8 : 4) || d > (track.theme.dunes ? 95 : 7.5) || Math.sin(x * 0.021 + 1) * Math.sin(z * 0.027) < (track.theme.dunes ? 0.12 : -9)) continue; c++;
    const h = 7 + R() * 5, y = heightAt(x, z) - 0.3, lean = (R() - 0.5) * 0.16, a0 = R() * 6.28; k.put(new THREE.CylinderGeometry(0.17, 0.3, h, 7, 1, true).translate(0, h / 2, 0).rotateZ(lean).translate(x, y, z), '#6f5840');
    const tx = x - Math.sin(lean) * h, ty = y + Math.cos(lean) * h, n = 13; for (let q = 0; q < n; q++) k.put(frond(3 + R() * 1.3).rotateX(-0.25 + (q % 3) * 0.3).rotateY(a0 + q / n * 6.283).translate(tx, ty, z), q % 2 ? '#51682c' : '#6b7d38');
  }
  if (track.theme.dunes) for (let t = 0; t < 4000 && rocks.g.length < 150; t++) { const x = -900 + R() * 1800, z = -260 + R() * 1000, d = far(x, z); if (d < 14 || (z < 92 && z > -62 && Math.abs(x) < 480)) continue; const s = 0.5 + R() * R() * 3.2; rocks.put(new THREE.IcosahedronGeometry(s, 0).scale(1.3, 0.65, 1).rotateY(R() * 6).translate(x, heightAt(x, z), z), R() < 0.5 ? '#a47850' : '#8c6442'); }
  add(k.done(), floodify(std({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), { constant: 0.3, key: 'palm' }), { cast: true });
  if (rocks.g.length) add(rocks.done(), floodify(std({ vertexColors: true, roughness: 1, flatShading: true }), { constant: 0.2, key: 'rock' }));
}
