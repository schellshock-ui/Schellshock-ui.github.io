// Sound. The engine is modelled on a turbocharged 90 degree V6: each of the six cylinders fires one exhaust pulse per
// two crank turns with uneven 90/150 degree gaps, and those pulses ring through a short exhaust pipe. Loops are rendered
// once at several rev points, on and off throttle, then pitched and cross-faded with the real revs.
const REFS = [4600, 7200, 9800, 12200];

function renderLoop(ctx, rpm, load, seed) {
  const sr = ctx.sampleRate, cycle = sr * 120 / rpm, cycles = Math.max(10, Math.round(sr * 0.9 / cycle)), n = Math.round(cycle * cycles);
  const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const angles = [0, 90, 240, 330, 480, 570], tone = Array.from({ length: 6 }, () => 0.8 + R() * 0.4);
  const modes = [[210, 0.9, 0.010], [430, 1, 0.007], [860, 0.75, 0.0045], [1550, 0.55, 0.003], [2700, 0.38 * (0.4 + load), 0.0018], [4300, 0.22 * load, 0.0011]];
  const len = Math.floor(sr * 0.022), pulse = [];
  for (let c = 0; c < 6; c++) {                                       // one impulse response per cylinder: slightly different pipe lengths
    const p = new Float32Array(len), det = 0.965 + c * 0.014; let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr; let v = 0; for (const [f, a, tau] of modes) v += a * Math.sin(6.28318 * f * det * t) * Math.exp(-t / tau);
      lp += (R() * 2 - 1 - lp) * 0.55; v += lp * (0.35 + 0.75 * load) * Math.exp(-t / 0.0022); p[i] = v * Math.min(1, t * 6000);
    }
    pulse.push(p);
  }
  for (let k = 0; k < cycles; k++) for (let c = 0; c < 6; c++) {
    const at = Math.round((k + angles[c] / 720 + (R() - 0.5) * 0.0022) * cycle), g = tone[c] * (0.92 + R() * 0.16) * (load > 0.5 ? 1 : 0.42 + (R() < 0.05 ? 0.8 : 0)), p = pulse[c];
    for (let i = 0; i < len; i++) d[(at + i + n) % n] += p[i] * g;
  }
  let m = 0, dc = 0; for (let i = 0; i < n; i++) dc += d[i]; dc /= n;
  for (let i = 0; i < n; i++) { d[i] = Math.tanh((d[i] - dc) * (0.7 + load * 0.7)); m = Math.max(m, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] *= 0.9 / m;
  return buf;
}

export class GameAudio {
  constructor() { this.ctx = null; this.on = true; this.vol = 0; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = this.ctx = new AC(); this.build(ctx); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) { this.ctx = null; }
  }

  build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    const comp = this.comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16; comp.connect(this.master);
    this.loops = REFS.map((r, i) => ({ on: renderLoop(ctx, r, 1, 101 + i * 7), off: renderLoop(ctx, r, 0.12, 907 + i * 13) }));
    const nb = this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const wave = ctx.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 2.2) * 0.9; } wave.curve = cv; this.curve = cv;
    this.me = this._engine(true); this.rivals = [this._engine(false), this._engine(false), this._engine(false)];
    const osc = (type, f) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0; o.connect(g); g.connect(comp); o.start(); return { o, g }; };
    this.turbo = osc('sine', 5000); this.turbo2 = osc('sine', 7500); this.mgu = osc('triangle', 1200); this.mgu2 = osc('sine', 2400);
    const hiss = (type, f, q) => { const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; src.connect(fl); fl.connect(g); g.connect(comp); src.start(); return { g, fl }; };
    this.air = hiss('bandpass', 6200, 2.5); this.wind = hiss('lowpass', 500, 0.5); this.squeal = hiss('bandpass', 1500, 6); this.crowd = hiss('bandpass', 850, 0.6); this.rough = hiss('lowpass', 190, 1); this.rain = hiss('highpass', 3200, 0.4);
    this.boost = 0; this.gear = 1; this.thr = 0; this.rpm = 4000; this.popT = 0;
  }

  _engine(mine) {
    const ctx = this.ctx, out = ctx.createGain(); out.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; lp.Q.value = 0.5;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 320; body.Q.value = 0.8; body.gain.value = 5;
    const rasp = ctx.createBiquadFilter(); rasp.type = 'peaking'; rasp.frequency.value = 2300; rasp.Q.value = 0.9; rasp.gain.value = 4;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    body.connect(rasp); rasp.connect(lp); lp.connect(pan); pan.connect(out); out.connect(this.comp);
    const refs = mine ? [0, 1, 2, 3] : [1, 3];
    const v = refs.map((i) => { const mk = (b) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0; const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(body); s.start(0, Math.random() * 0.5); return { s, g }; };
      return { rpm: REFS[i], on: mk(this.loops[i].on), off: mk(this.loops[i].off) }; });
    return { out, lp, body, rasp, pan, v };
  }

  _drive(e, rpm, load, gain, pitch = 1) {
    const t = this.ctx.currentTime, v = e.v;
    let k = 0; while (k < v.length - 2 && rpm > v[k + 1].rpm) k++;
    const f = Math.max(0, Math.min(1, (rpm - v[k].rpm) / (v[k + 1].rpm - v[k].rpm)));
    for (let i = 0; i < v.length; i++) {
      const w = i === k ? Math.cos(f * 1.5708) : i === k + 1 ? Math.sin(f * 1.5708) : 0;
      const r = Math.max(0.3, Math.min(2.6, rpm / v[i].rpm * pitch));
      v[i].on.s.playbackRate.setTargetAtTime(r, t, 0.018); v[i].off.s.playbackRate.setTargetAtTime(r, t, 0.018);
      v[i].on.g.gain.setTargetAtTime(w * load, t, 0.03); v[i].off.g.gain.setTargetAtTime(w * (1 - load) * 0.7, t, 0.03);
    }
    e.out.gain.setTargetAtTime(gain, t, 0.03);
  }

  // k 0..1: how deep inside the tunnel you are. The echo is only wired up while you need it.
  tunnel(k) {
    if (!this.ctx) return; const c = this.ctx; if (!this.echo) { if (k < 0.02) return; const n = Math.floor(c.sampleRate * 1.1), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * 0.42; d[i] = lp * Math.exp(-t * 4.2) * (t < 0.012 ? t / 0.012 : 1); } for (const [t, a] of [[0.019, 0.9], [0.037, 0.7], [0.058, 0.5], [0.083, 0.35]]) d[Math.floor((t + ch * 0.003) * c.sampleRate)] += a; } const v = c.createConvolver(); v.buffer = b; const g = c.createGain(); g.gain.value = 0; v.connect(g); g.connect(this.master); this.echo = { v, g, on: false }; }
    const e = this.echo; if (k > 0.02 && !e.on) { this.comp.connect(e.v); e.on = true; } else if (k < 0.005 && e.on) { this.comp.disconnect(e.v); e.on = false; } e.g.gain.setTargetAtTime(k * 0.85, c.currentTime, 0.06);
  }
  duck(k) { this.duckK = k; if (this.ctx && this.vol !== undefined) this.setVolume(this.vol); }
  // the click and hiss of a radio opening or closing
  squelch() { this.beep(1500, 0.045, 0.035); this._burst(2300, 1.1, 0.07, 0.16, 'bandpass', 0.03); }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(this.on ? v * (this.duckK === undefined ? 1 : this.duckK) : 0, this.ctx.currentTime, 0.08); }

  // short noise burst through a filter: shift cracks, overrun pops, impacts, wheel guns
  _burst(freq, q, dur, vol, type = 'bandpass', delay = 0, end = 0) {
    if (!this.ctx || !(vol > 0.0002)) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); if (end) f.frequency.exponentialRampToValueAtTime(end, t + dur); f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.comp); s.start(t, Math.random() * 1.5, dur + 0.05);
  }

  // cam: 0 chase (behind the exhaust), 1 T-cam and 2 nose (more intake and turbo), 3 trackside
  update(c, cars, cam, camera, wet, crowdLevel, dt, silent) {
    if (!this.ctx) return; const t = this.ctx.currentTime, tv = cam === 3, sp = Math.abs(c.u);
    const thr = c.retired ? 0 : c.throttle, load = this.load = (this.load || 0) + (thr - (this.load || 0)) * Math.min(1, dt * 14);
    this.rpm += (Math.max(4000, c.rpm) - this.rpm) * Math.min(1, dt * 22);
    let dist = 0, pitch = 1, gain = silent || c.retired ? 0 : 0.5;
    if (tv) { const q = this._where(c, camera, dt, this.me); dist = q.d; pitch = q.p; gain *= 1.2 / (1 + dist / 16); }
    // gear changes: a tiny ignition cut and a crack going up, a blip and pops coming down
    if (c.gear !== this.gear) {
      if (c.gear > this.gear && thr > 0.4) { this._burst(1900, 0.7, 0.05, 0.42 * gain * 2); this._burst(240, 0.9, 0.07, 0.4 * gain * 2, 'lowpass'); this.cut = 0.045; }
      else if (c.gear < this.gear && sp > 12) { for (let i = 0; i < 2 + Math.random() * 2; i++) this._burst(700 + Math.random() * 900, 0.8, 0.045, 0.34 * gain * 2, 'bandpass', 0.02 + i * 0.05 + Math.random() * 0.03); this.blip = 0.09; }
      this.gear = c.gear;
    }
    if (this.cut > 0) { this.cut -= dt; gain *= 0.3; } if (this.blip > 0) this.blip -= dt;
    this._drive(this.me, this.rpm * (this.blip > 0 ? 1.05 : 1), Math.max(0.04, load, this.blip > 0 ? 0.7 : 0), gain * (0.62 + 0.38 * load), pitch);
    const br = tv ? 9000 / (1 + dist / 45) : cam === 0 ? 5200 : 7600;
    this.me.lp.frequency.setTargetAtTime(br * (0.55 + 0.45 * load), t, 0.05); this.me.body.gain.setTargetAtTime(cam === 0 ? 7 : 4, t, 0.1); this.me.rasp.gain.setTargetAtTime(cam === 1 || cam === 2 ? 7 : 4, t, 0.1);
    // turbo spools with load, whistles, and flutters when you lift
    const want = load * Math.min(1, this.rpm / 9000); this.boost += (want - this.boost) * Math.min(1, dt * (want > this.boost ? 2.6 : 4.5));
    const near = tv ? 0.5 / (1 + dist / 12) : cam === 0 ? 0.6 : 1, tf = 3600 + this.boost * 5200;
    this.turbo.o.frequency.setTargetAtTime(tf, t, 0.04); this.turbo2.o.frequency.setTargetAtTime(tf * 1.51, t, 0.04);
    this.turbo.g.gain.setTargetAtTime(gain * near * this.boost * 0.024, t, 0.05); this.turbo2.g.gain.setTargetAtTime(gain * near * this.boost * 0.01, t, 0.05);
    this.air.fl.frequency.setTargetAtTime(2600 + this.boost * 4200, t, 0.05); this.air.g.gain.setTargetAtTime(gain * near * this.boost * 0.16, t, 0.05);
    if (this.thr > 0.6 && thr < 0.25 && this.boost > 0.45) for (let i = 0; i < 6; i++) this._burst(2400 - i * 190, 2.5, 0.035, gain * near * 0.3 * (1 - i * 0.13), 'bandpass', i * 0.036);
    if (thr < 0.1 && this.rpm > 7500) { this.popT -= dt; if (this.popT < 0) { this.popT = 0.05 + Math.random() * 0.22; this._burst(420 + Math.random() * 1000, 0.9, 0.04, gain * 0.42 * Math.random()); } }
    this.thr = thr;
    // electric motor: harvests under braking, deploys with boost
    const el = c.boosting ? 0.9 : c.brake > 0.2 && sp > 12 ? 0.75 : 0.12 * load, mf = 420 + sp * 31;
    this.mgu.o.frequency.setTargetAtTime(mf, t, 0.03); this.mgu2.o.frequency.setTargetAtTime(mf * 2.98, t, 0.03);
    this.mgu.g.gain.setTargetAtTime(gain * near * el * 0.1, t, 0.06); this.mgu2.g.gain.setTargetAtTime(gain * near * el * 0.035, t, 0.06);
    // the three nearest rivals, with doppler and left/right position
    const others = cars.filter((o) => o !== c && !o.removed && !o.retired).map((o) => [o, (o.x - camera.position.x) ** 2 + (o.z - camera.position.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const e = this.rivals[i], o = others[i] && others[i][0]; if (!o || silent) { e.out.gain.setTargetAtTime(0, t, 0.08); continue; }
      const q = this._where(o, camera, dt, e), g = 0.55 / (1 + (q.d / 11) ** 1.35); if (e.car !== o) { e.car = o; q.p = 1; }
      this._drive(e, Math.max(4000, o.rpm), Math.max(0.05, o.throttle), g, q.p); e.lp.frequency.setTargetAtTime(9000 / (1 + q.d / 30), t, 0.08);
    }
    const on = silent ? 0 : 1;
    this.wind.g.gain.setTargetAtTime(on * (tv ? 0.02 : Math.min(0.2, sp * sp / 34000)), t, 0.1); this.wind.fl.frequency.setTargetAtTime(300 + sp * 9, t, 0.1);
    const sq = Math.max(0, c.slip - 0.17) * 2 + c.lockF * 0.6 + c.spinR * 0.3;
    this.squeal.g.gain.setTargetAtTime(on * (c.surface < 2 && sp > 8 ? Math.min(0.16, sq * 0.22) * (1 - 0.8 * wet) : 0), t, 0.06); this.squeal.fl.frequency.setTargetAtTime(1150 + sp * 7, t, 0.1);
    this.rough.g.gain.setTargetAtTime(on * (c.surface >= 1 && c.surface < 4 ? Math.min(0.5, sp / 40) * 0.5 : 0) + on * (c.brk & 60 && sp > 3 ? 0.4 : c.brk & 1536 && sp > 3 ? 0.18 : 0), t, 0.05);
    this.crowd.g.gain.setTargetAtTime(crowdLevel * 0.05, t, 0.4); this.rain.g.gain.setTargetAtTime(on * wet * 0.035, t, 0.4);
  }

  _where(o, cam, dt, e) {
    const dx = o.x - cam.position.x, dz = o.z - cam.position.z, dy = (o.y || 0) - cam.position.y, d = Math.sqrt(dx * dx + dz * dz + dy * dy);
    const v = e.d !== undefined && dt > 0 ? Math.max(-110, Math.min(110, (d - e.d) / dt)) : 0; e.d = d; e.vs = (e.vs || 0) + (v - (e.vs || 0)) * Math.min(1, dt * 10);
    if (e.pan.pan) { const m = cam.matrixWorld.elements; e.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (dx * m[0] + dz * m[2]) / (d + 3))), this.ctx.currentTime, 0.05); }
    return { d, p: Math.max(0.7, Math.min(1.45, 343 / (343 + e.vs))) };
  }

  crash(v) { const g = Math.min(1, v / 20); this._burst(130, 0.8, 0.45, 1.2 * g, 'lowpass', 0, 45); this._burst(1700, 0.8, 0.16, 0.7 * g); for (let i = 0; i < 5; i++) this._burst(2200 + Math.random() * 3200, 7, 0.12, 0.35 * g, 'bandpass', 0.05 + Math.random() * 0.5); }
  thunder(delay, k) { this._burst(900, 0.6, 0.5, 0.5 * k, 'lowpass', delay, 90); for (let i = 0; i < 4; i++) this._burst(150 - i * 22, 0.7, 1.5, (0.9 - i * 0.16) * k, 'lowpass', delay + 0.15 + i * 0.55, 45); }
  wheelGun() { for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) this._burst(2600 + i * 60, 3, 0.03, 0.18, 'bandpass', k * 1.1 + i * 0.032); }
  radio() { this.beep(1250, 0.05, 0.05); this.beep(1650, 0.05, 0.05, 0.07); }
  beep(freq = 660, dur = 0.14, vol = 0.12, delay = 0) {
    if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + delay;
    o.type = 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
}
