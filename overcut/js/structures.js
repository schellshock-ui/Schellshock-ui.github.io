// Big one-off structures: the tunnel, the crossover bridge, the harbour with its yachts, the old banking and the neon boulevard.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floodify, canvasTexture, rng, U, smooth, clamp } from './shared.js';
import { heightAt, HW, SPONSORS } from './track.js';

const col3 = (h, k = 1) => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; };
class Kit {
  constructor() { this.g = []; }
  put(g, color, k = 1) { if (g.attributes.uv) g.deleteAttribute('uv'); const c = col3(color, k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(g.index ? g.toNonIndexed() : g); return this; }
  box(w, h, d, x, y, z, color, k) { return this.put(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, k); }
  done() { return mergeGeometries(this.g); }
}
// sweep a cross-section along the lap. prof(i, k) returns [[d, y], ...], tint(i, j, s) an [r, g, b]
function sweep(track, a, b, prof, tint, skip) {
  const pos = [], col = [], idx = [], uv = [], L = ((b - a) % track.n + track.n) % track.n; let m = 0;
  for (let k = 0; k <= L; k++) {
    const i = track.W(a + k), p = prof(i, k / L), y0 = heightAt(track.px[i], track.pz[i], i); m = p.length;
    p.forEach(([d, y, abs], j) => { pos.push(track.px[i] + track.nx[i] * d, abs ? y : y0 + y, track.pz[i] + track.nz[i] * d); col.push(...tint(i, j, k * track.ds)); uv.push(j / (m - 1), k * track.ds / 4); });
    if (k && !(skip && skip(i))) for (let j = 0; j < m - 1; j++) { const q = (k - 1) * m + j; idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const yawAt = (t, i) => Math.atan2(t.tx[i], t.tz[i]);
const at = (t, i, d, y) => [t.px[i] + t.nx[i] * d, heightAt(t.px[i], t.pz[i], i) + y, t.pz[i] + t.nz[i] * d];

// ---- the tunnel: lamps down both sides, one wall open to the sea between columns, a hotel on the roof
export function buildTunnel(track, add, std) {
  const [a, b] = track.span.tunnel, n = track.n, L = (b - a + n) % n, lamp = (s) => 0.62 + 0.38 * Math.cos(s * 0.7854), warm = [1.0, 0.84, 0.6], wl = (i) => track.wl[i], wr = (i) => track.wr[i];
  const sh = (base, k) => (i, j, s) => { const q = lamp(s) * k(j); return base.map((c, e) => c * warm[e] * q); };
  const open = (k) => k > 0.2 && k < 0.8, K = (i) => ((i - a + n) % n) / L, day = track._open = [];
  const parts = [
    sweep(track, a, b, (i) => [[-(HW - 0.4), 0.052], [-HW - 1, 0.052], [-wr(i), 0.052]], sh([0.2, 0.19, 0.18], () => 0.8)),
    sweep(track, a, b, (i) => [[HW - 0.4, 0.052], [HW + 1, 0.052], [wl(i), 0.052]], sh([0.2, 0.19, 0.18], () => 0.8)),
    sweep(track, a, b, (i) => [[-wr(i), 0], [-wr(i), 1.05], [-wr(i), 1.06], [-wr(i), 3.4], [-wr(i), 4.8], [-wr(i) + 1.8, 6.4], [0, 6.7], [wl(i) - 1.8, 6.4], [wl(i), 4.8], [wl(i), 4.2]], (i, j, s) => { const base = j < 2 ? ((s / 3 | 0) % 2 ? [0.55, 0.08, 0.06] : [0.75, 0.74, 0.7]) : [0.62, 0.6, 0.56], q = lamp(s) * [0.7, 0.7, 0.75, 1.0, 1.15, 0.6, 0.34, 0.6, 1.15, 0.9][j]; return base.map((c, e) => c * warm[e] * q); }),
    sweep(track, a, b, (i) => [[wl(i), 0], [wl(i), 1.05]], (i, j, s) => ((s / 3 | 0) % 2 ? [0.42, 0.06, 0.05] : [0.6, 0.55, 0.45])),
    sweep(track, a, b, (i) => [[wl(i), 1.05], [wl(i), 4.2]], sh([0.62, 0.6, 0.56], () => 0.9), (i) => open(K(i))),
  ];
  const kit = new Kit(), lampK = new Kit();
  for (let k = 0; k <= L; k++) { const i = track.W(a + k), y = yawAt(track, i);
    if (k % 4 === 0) for (const sd of [1, -1]) { const p = at(track, i, sd * ((sd > 0 ? wl(i) : wr(i)) - 1.2), 5.75); lampK.put(new THREE.BoxGeometry(0.35, 0.12, 2.2).rotateZ(sd * 0.72).rotateY(y).translate(...p), '#ffd9a0', 5.5); }
    if (k % 5 === 0 && open(K(i))) { const p = at(track, i, wl(i) + 0.35, 2.6); kit.put(new THREE.BoxGeometry(0.9, 3.3, 0.9).rotateY(y).translate(...p), '#cfc8ba', 0.8); } }
  const inner = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); add(mergeGeometries(parts), inner, { receive: false });
  add(lampK.done(), new THREE.MeshBasicMaterial({ vertexColors: true }), { receive: false });
  // ---- outside: roof slab, planted terrace, stone portals
  const stone = [0.6, 0.55, 0.47], out = [
    sweep(track, a, b, (i) => [[wl(i) + 1.1, -3], [wl(i) + 1.1, 1.0], [wl(i), 1.06]], () => stone),
    sweep(track, a, b, (i) => [[wl(i), 4.2], [wl(i) + 1.1, 4.2], [wl(i) + 1.1, 8.3], [wl(i) + 0.6, 8.3], [wl(i) + 0.6, 7.3], [-wr(i) - 1.2, 7.3], [-wr(i) - 1.2, 8.1], [-wr(i) - 1.8, 8.1], [-wr(i) - 1.8, -3]], (i, j) => (j === 4 || j === 5 ? [0.24, 0.27, 0.16] : stone)),
    sweep(track, a, b, (i) => [[wl(i) + 1.1, 1], [wl(i) + 1.1, 4.2]], () => stone, (i) => open(K(i)))];
  for (const [i, sg] of [[a, -1], [b, 1]]) { const y = yawAt(track, i), w = wl(i), v = wr(i), s = new THREE.Shape(); s.moveTo(-w - 2.4, -3); s.lineTo(-w - 2.4, 9.4); s.lineTo(v + 3, 9.4); s.lineTo(v + 3, -3); s.closePath(); const h = new THREE.Path(); [[-w, -2.99], [-w, 4.8], [-w + 1.8, 6.4], [v - 1.8, 6.4], [v, 4.8], [v, -2.99]].forEach(([x, q], k) => (k ? h.lineTo(x, q) : h.moveTo(x, q))); h.closePath(); s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false }).rotateY(y).translate(...at(track, i, 0, 0)); g.translate(track.tx[i] * (sg < 0 ? -0.9 : 0), 0, track.tz[i] * (sg < 0 ? -0.9 : 0)); g.deleteAttribute('uv'); kit.put(g, '#c9bfa9'); }
  const og = mergeGeometries(out); og.deleteAttribute('uv'); const kg = kit.done(); kg.deleteAttribute('uv');
  add(mergeGeometries([og.toNonIndexed(), kg]), floodify(std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), { constant: 0.35, key: 'tun' }), { cast: true });
}

// ---- the crossover: retaining walls on the ramps, a deck on piers where the lower road runs through
export function buildBridge(track, add, std) {
  const [a, b] = track.span.bridge, n = track.n, L = (b - a + n) % n, conc = [0.56, 0.56, 0.54], low = (i, d) => { const x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d; return heightAt(x, z) - 1.2; };
  // which parts of the deck have the other road below them
  const gap = new Uint8Array(n); for (let k = 0; k <= L; k++) { const i = track.W(a + k); for (let q = 0; q < n; q++) { if (track.brg[q]) continue; if (track.deck.y[i] - track.py[q] > 4.5 && Math.hypot(track.px[i] - track.px[q], track.pz[i] - track.pz[q]) < Math.max(track.wl[q], track.wr[q]) + 9.5) { gap[i] = 1; break; } } }
  const S = (i, j) => (j === 1 || j === 2 ? [0.7, 0.7, 0.68] : conc), parts = [], pier = new Kit(), w = (i, sd) => (sd > 0 ? track.wl[i] : track.wr[i]);
  for (const sd of [1, -1]) {
    parts.push(sweep(track, a, b, (i) => [[sd * (HW + 0.05), 0.03], [sd * (w(i, sd) + 0.1), 0.03]], () => [0.4, 0.4, 0.39]));
    parts.push(sweep(track, a, b, (i) => [[sd * (w(i, sd) + 0.15), 0], [sd * (w(i, sd) + 0.15), 0.9], [sd * (w(i, sd) + 0.7), 0.9], [sd * (w(i, sd) + 0.7), -1.3]], S));
    parts.push(sweep(track, a, b, (i) => [[sd * (w(i, sd) + 0.6), -1.25], [sd * (w(i, sd) + 0.6), Math.min(low(i, sd * (w(i, sd) + 0.6)), heightAt(track.px[i], track.pz[i], i) - 1.3), 1]], () => conc, (i) => gap[i]));
  }
  parts.push(sweep(track, a, b, (i) => [[track.wl[i] + 0.7, -1.3], [-track.wr[i] - 0.7, -1.3]], () => [0.3, 0.3, 0.29], (i) => !gap[i]));
  // closing walls at both ends of the opening
  for (let k = 1; k < L; k++) { const i = track.W(a + k), p = track.W(i - 1); if (gap[i] !== gap[p]) { const y1 = heightAt(track.px[i], track.pz[i], i) - 1.2, y0 = low(i, 0), W = track.wl[i] + track.wr[i] + 1.3, h = Math.max(0.5, y1 - y0); pier.put(new THREE.BoxGeometry(W, h, 0.8).rotateY(yawAt(track, i)).translate(...at(track, i, (track.wl[i] - track.wr[i]) / 2, 0).map((v, e) => (e === 1 ? y0 + h / 2 : v))), '#a3a39d'); } }
  const g = mergeGeometries(parts); g.deleteAttribute('uv'); const all = [g.toNonIndexed()]; if (pier.g.length) { const q = pier.done(); q.deleteAttribute('uv'); all.push(q); }
  add(mergeGeometries(all), floodify(std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), { constant: 0.4, key: 'brg' }), { cast: true });
  // a sponsor banner on both sides of the bridge
  const m = [...gap].reduce((s, v, i) => (v ? s.concat(i) : s), []), mid = m[m.length >> 1]; if (mid === undefined) return;
  const tx = canvasTexture(1024, 96, (c) => { c.fillStyle = '#0a1b1e'; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#38d6b4'; c.fillRect(0, 0, 1024, 8); c.fillStyle = '#fff'; c.font = '800 62px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(track.name.toUpperCase(), 512, 54); });
  const bs = [1, -1].map((sd) => new THREE.PlaneGeometry(22, 2).rotateY(Math.atan2(track.nx[mid] * sd, track.nz[mid] * sd)).translate(...at(track, mid, sd * (w(mid, sd) + 0.78), -0.35)));
  add(mergeGeometries(bs), floodify(std({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.15, roughness: 0.6 }), { constant: 0.5, key: 'bban' }), { receive: false });
}

// ---- sea, quays and yachts
export function buildSea(track, add, std) {
  const wm = track.waterMat = std({ color: 0x0b2c38, roughness: 0.12, metalness: 0.25 });
  wm.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uNight = U.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform float uTime, uNight;\nvec2 wv(vec2 p, vec2 d, float f, float sp){ float a = dot(p, d) * f + uTime * sp; return d * cos(a); }')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float far = smoothstep(700.0, 20.0, length(vViewPosition)); vec2 n2 = wv(vW, vec2(0.8, 0.6), 0.55, 1.1) + wv(vW, vec2(-0.5, 0.87), 0.83, 1.4) + 0.7 * wv(vW, vec2(0.96, -0.28), 1.7, 2.1) + 0.6 * wv(vW, vec2(-0.7, -0.7), 2.9, 2.8) + 0.4 * wv(vW + sin(vW.yx * 0.7), vec2(0.2, 0.98), 5.1, 3.9);
          normal = normalize((viewMatrix * vec4(normalize(vec3(n2.x * 0.045 * far, 1.0, n2.y * 0.045 * far)), 0.0)).xyz); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.16, 0.17), 0.5 + 0.5 * sin(vW.x * 0.021 + sin(vW.y * 0.017) * 2.0)) * mix(1.0, 0.25, uNight);');
  };
  track.shiny.push(wm);
  add(new THREE.PlaneGeometry(3800, 3400, 1, 1).rotateX(-Math.PI / 2).translate(0, -1.5, 0), wm);
  const k = new Kit(), R = rng(19), [x0, x1, z0, z1] = track.theme.sea[0], q = '#a89f8e', top = 0.62;
  // quays: stone edge, bollards and lamps around the basin, and a long mole on the open side
  k.box(x1 - x0 + 26, 5, 13, (x0 + x1) / 2, top - 5, z1 + 5, q).box(x1 - x0 + 26, 5, 12, (x0 + x1) / 2, top - 5.25, z0 - 6, q).box(13, 5, z1 - z0, x0 - 6, top - 5, (z0 + z1) / 2, q).box(13, 5, z1 - z0, x1 + 6, top - 5, (z0 + z1) / 2, q); k.box(2600, 6, 10, 0, -5.6, -67, q);
  const glow = new Kit(); for (let x = x0 + 8; x < x1; x += 14) for (const z of [z0 - 1.2, z1 - 0.6]) { k.box(0.35, 0.5, 0.35, x, top - 0.2, z, '#2d3033'); if ((x - x0) % 28 < 14) { k.box(0.12, 4.2, 0.12, x + 5, top, z, '#4a4f54'); glow.put(new THREE.SphereGeometry(0.28, 10, 8).translate(x + 5, top + 4.4, z), '#ffe2ae', 1); } }
  // one yacht: raked hull, stacked decks, dark glass, a mast
  const hull = (l, w, h) => { const s = new THREE.Shape(); s.moveTo(0, -l / 2); s.lineTo(w / 2, -l / 2); s.lineTo(w / 2, l * 0.12); s.quadraticCurveTo(w * 0.42, l * 0.38, 0, l / 2); s.quadraticCurveTo(-w * 0.42, l * 0.38, -w / 2, l * 0.12); s.lineTo(-w / 2, -l / 2); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, h, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = p.getY(i) / h; p.setX(i, p.getX(i) * (0.72 + 0.28 * f)); p.setZ(i, p.getZ(i) * (0.93 + 0.07 * f)); if (p.getZ(i) > l * 0.2 && f > 0.5) p.setY(i, p.getY(i) + (p.getZ(i) - l * 0.2) * 0.07); } g.computeVertexNormals(); g.deleteAttribute('uv'); return g; };
  const yacht = (x, z, yaw, l) => {
    const w = l * 0.23, h = l * 0.1, M = (g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.rotateY(yaw).translate(x, -1.9, z); }, B = (bw, bh, bl, y, bz, c, kk) => k.put(M(new THREE.BoxGeometry(bw, bh, bl).translate(0, y + bh / 2, bz)), c, kk), dark = R() < 0.2;
    k.put(M(hull(l, w, h)), dark ? '#1b2a3c' : '#f2f3f2'); B(w * 0.93, 0.08, l * 0.9, h, -l * 0.04, '#b98f62');
    let y = h, lw = w * 0.78, ll = l * 0.56, bz = -l * 0.06; const decks = l > 34 ? 3 : l > 20 ? 2 : 1; for (let d = 0; d < decks; d++) { const dh = Math.min(2.3, l * 0.072); B(lw, dh * 0.42, ll, y, bz, '#f4f5f4'); B(lw * 0.985, dh * 0.4, ll * 0.97, y + dh * 0.42, bz, '#10171e'); B(lw * 1.06, dh * 0.18, ll * 1.06, y + dh * 0.82, bz - ll * 0.02, '#f7f7f5'); glow.put(M(new THREE.BoxGeometry(lw * 1.0, 0.05, ll * 1.0).translate(0, y + dh * 0.8, bz - ll * 0.02)), '#ffdca0', 0.8); y += dh; lw *= 0.84; ll *= 0.68; bz -= l * 0.03; }
    B(0.14, l * 0.12, 0.14, y, bz, '#d8dcde'); B(w * 0.4, 0.08, 0.1, y + l * 0.09, bz, '#d8dcde');
  };
  for (let x = x0 + 16; x < x1 - 10;) { const l = 13 + R() * 16; yacht(x, z1 - 2.5 - l / 2, Math.PI + (R() - 0.5) * 0.06, l); x += l * 0.23 + 3 + R() * 7; } for (let x = x0 + 30; x < x1 - 20;) { const l = 20 + R() * 24; yacht(x, z0 + 3 + l / 2, (R() - 0.5) * 0.05, l); x += l * 0.23 + 8 + R() * 22; }
  for (let i = 0; i < 9; i++) { const l = 26 + R() * 46; yacht(-900 + i * 220 + R() * 120, -130 - R() * 330, R() * 6.3, l); }
  k.g.forEach((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); }); glow.g.forEach((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); });
  add(k.done(), floodify(std({ vertexColors: true, roughness: 0.4 }), { constant: 0.3, key: 'sea' }), { cast: true });
  track.harbourMat = new THREE.MeshBasicMaterial({ vertexColors: true }); add(glow.done(), track.harbourMat, { receive: false });
}

// ---- a stretch of abandoned banking, half lost in the trees
export function buildBanking(track, add, std) {
  const B = track.theme.banking, pos = [], col = [], idx = [], N = 90, M = 8, R = rng(3);
  for (let i = 0; i <= N; i++) { const a = B.a0 + (B.a1 - B.a0) * i / N, e = smooth(0, 0.12, i / N) * smooth(1, 0.88, i / N); for (let j = 0; j <= M; j++) { const t = j / M, r = B.r + t * 9.5, x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r, y = heightAt(x, z) + 0.15 + e * t * t * 6.2, s = 0.36 + R() * 0.08 + (i % 6 === 0 ? -0.09 : 0); pos.push(x, y, z); col.push(s * 1.02, s, s * 0.92); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j; idx.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  add(g, floodify(std({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { constant: 0.12, key: 'bank' }), { cast: true });
}
export const nearBanking = (t, x, z) => { const B = t.theme.banking; if (!B) return false; const r = Math.hypot(x - B.x, z - B.z), a = Math.atan2(z - B.z, x - B.x); return a > B.a0 - 0.03 && a < B.a1 + 0.03 && r > B.r - 5 && r < B.r + 16; };

// ---- the boulevard: walls of moving light, neon edges and a gate of screens over the road
export function buildNeon(track, add, std) {
  const R = rng(23), faces = [], tubes = new Kit(), frame = new Kit(), names = [...SPONSORS, 'OVERCUT', 'NEON MILE', 'JACKPOT', 'LIVE TONIGHT'];
  const text = canvasTexture(1024, 1536, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1536); names.forEach((s, i) => { c.fillStyle = '#fff'; c.font = 'italic 900 92px Archivo,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 512, i * 128 + 66, 980); }); }, { linear: true, aniso: 8 });
  const face = (x, y, z, yaw, w, h, id, st) => { const g = new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z), a = new Float32Array(16); for (let i = 0; i < 4; i++) a.set([id, st, w, h], i * 4); g.setAttribute('aSig', new THREE.BufferAttribute(a, 4)); faces.push(g); };
  const pal = ['#ff2f8e', '#2fe6ff', '#ffb52f', '#8a4bff', '#3dff8f', '#ff4a2f'];
  let id = 0; for (const sd of [1, -1]) for (let i = 20; i < track.n - 20; i += 17) {
    if (track.onStraight(i)) continue; const w = 12 + R() * 9, h = 8 + R() * 16, d = sd * ((sd > 0 ? track.wl[i] : track.wr[i]) + 7.2), x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d; if (z < 96 && Math.abs(x) < 482) continue;
    let ok = true; for (let q = 0; q < track.n && ok; q += 4) if (Math.hypot(x - track.px[q], z - track.pz[q]) < Math.max(track.wl[q], track.wr[q]) + 5) ok = false; if (!ok) continue;
    const yaw = Math.atan2(-track.nx[i] * sd, -track.nz[i] * sd), y0 = heightAt(x, z) + 5.2, fx = Math.sin(yaw), fz = Math.cos(yaw); face(x + fx * 0.35, y0 + h / 2, z + fz * 0.35, yaw, w, h, id++, Math.floor(R() * 5));
    frame.put(new THREE.BoxGeometry(w + 0.7, h + 0.7, 0.5).rotateY(yaw).translate(x, y0 + h / 2, z), '#101216'); for (const s of [-1, 1]) frame.put(new THREE.BoxGeometry(0.7, 5.6, 0.7).rotateY(yaw).translate(x + fz * s * w * 0.32, y0 - 2.8, z - fx * s * w * 0.32), '#22262b');
    const c = pal[id % 6]; for (const s of [-1, 1]) { tubes.put(new THREE.BoxGeometry(0.16, h + 0.9, 0.16).rotateY(yaw).translate(x + fz * s * (w / 2 + 0.4) + fx * 0.3, y0 + h / 2, z - fx * s * (w / 2 + 0.4) + fz * 0.3), c, 1); tubes.put(new THREE.BoxGeometry(w + 0.9, 0.16, 0.16).rotateY(yaw).translate(x + fx * 0.3, y0 + h / 2 + s * (h / 2 + 0.4), z + fz * 0.3), c, 1); }
  }
  // gates of light across the boulevard
  for (const f of [0.47, 0.535, 0.6]) { const i = Math.round(track.n * f), y = heightAt(track.px[i], track.pz[i]), yaw = Math.atan2(-track.tx[i], -track.tz[i]), W = track.wl[i] + track.wr[i] + 3; for (const sd of [1, -1]) { const d = sd * ((sd > 0 ? track.wl[i] : track.wr[i]) + 1.2); frame.put(new THREE.BoxGeometry(1, 9, 1).rotateY(yaw).translate(track.px[i] + track.nx[i] * d, y + 4.5, track.pz[i] + track.nz[i] * d), '#15181c'); tubes.put(new THREE.BoxGeometry(0.2, 9, 0.2).rotateY(yaw).translate(track.px[i] + track.nx[i] * d - track.tx[i] * 0.62, y + 4.5, track.pz[i] + track.nz[i] * d - track.tz[i] * 0.62), pal[Math.round(f * 100) % 6], 1); }
    frame.put(new THREE.BoxGeometry(W, 3.2, 1).rotateY(yaw).translate(track.px[i], y + 9.4, track.pz[i]), '#15181c'); face(track.px[i] - track.tx[i] * 0.56, y + 9.4, track.pz[i] - track.tz[i] * 0.56, yaw, W - 0.6, 2.7, [9, 8, 11][Math.round(f * 100) % 3], 0); }
  const m = track.neonMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uNight: U.uNight, uText: { value: text } }, vertexShader: 'attribute vec4 aSig; varying vec4 vS; varying vec2 vU; void main(){ vS = aSig; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec4 vS; varying vec2 vU; uniform float uTime, uNight; uniform sampler2D uText;
      vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      void main(){ float id = vS.x, st = vS.y; vec2 q = vU * vS.zw, u = vU; vec3 a = hue(id * 0.137 + uTime * 0.02), b = hue(id * 0.137 + 0.42), c;
        if (st < 0.5) c = mix(a, b, u.x) * (0.25 + 0.2 * sin(q.x * 0.9 - uTime * 3.0));
        else if (st < 1.5) c = a * smoothstep(0.35, 0.5, abs(fract((q.x + q.y) * 0.16 - uTime * 0.35) - 0.5)) + b * 0.22;
        else if (st < 2.5) { float r = length(q - vS.zw * 0.5); c = mix(b, a, 0.5 + 0.5 * sin(r * 1.1 - uTime * 3.2)) * (0.35 + 0.5 * smoothstep(0.9, 0.2, r / vS.w)); }
        else if (st < 3.5) { float e = fract(sin(floor(q.x * 1.3) * 91.7 + floor(uTime * 5.0 + id) * 13.1) * 437.5); c = mix(a, b, u.y) * step(u.y, 0.15 + 0.75 * e) * 0.85 + 0.03; }
        else { c = mix(a, b, 0.5 + 0.5 * sin(q.x * 0.5 + sin(q.y * 0.6 + uTime) * 1.6 + uTime * 0.8)) * 0.6; }
        float hh = min(1.0, vS.z / 9.6 / vS.w) , vy = (u.y - 0.5) / max(hh, 0.05) + 0.5; if (vy > 0.0 && vy < 1.0) { float k = mod(id, 12.0), t = texture2D(uText, vec2(u.x, 1.0 - (k + 1.0 - vy) / 12.0)).r; c = mix(c * (1.0 - 0.35), vec3(1.35), t); }
        vec2 px = abs(fract(q * 9.0) - 0.5); float led = mix(1.0, 1.25 * smoothstep(0.5, 0.2, max(px.x, px.y)), smoothstep(0.12, 0.02, fwidth(q.x)));
        gl_FragColor = vec4(c * led * mix(0.8, 1.5, uNight), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  add(mergeGeometries(faces), m, { receive: false }); frame.g.forEach((g) => g.deleteAttribute('uv')); add(frame.done(), std({ vertexColors: true, roughness: 0.6 }), { cast: true });
  track.tubeMat = new THREE.MeshBasicMaterial({ vertexColors: true }); add(tubes.done(), track.tubeMat, { receive: false });
}
