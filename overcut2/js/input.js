// Player input: Xbox controller (standard mapping), touch controls and keyboard.
import { clamp } from './shared.js';

export class Input {
  constructor() {
    this.state = { steer: 0, throttle: 0, brake: 0, boost: false, shiftUp: false, shiftDown: false, reverse: 0 };
    this.lookBack = false; this.lookX = 0;
    this.events = [];                      // 'camera', 'pause', 'reset', 'up', 'down', 'left', 'right', 'accept', 'back'
    this.keys = {}; this.prevButtons = [];
    this.touch = { steer: 0, gas: 0, brake: 0, boost: false, active: false };
    this.padConnected = false; this.padBlocked = false; this.padName = '';
    this.deadzone = 0.09; this.linearity = 1.5; this.sensitivity = 1;
    this.tilt = { on: false, live: false, a: 0, zero: 0 }; this.lookY = 0; this.zoom = 0;
    this.rumbleOn = true; this._kSteer = 0;
    addEventListener('keydown', (e) => { if (!this.keys[e.code]) this._key(e.code); this.keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
    addEventListener('gamepadconnected', () => { this.padConnected = true; });
    addEventListener('gamepaddisconnected', () => { this.padConnected = false; });
  }

  // Tilt steering needs the browser's motion sensor. Returns true once readings arrive, false where the app or browser does not allow it.
  async tiltOn() {
    const T = this.tilt; if (T.live) { T.on = true; T.zero = T.a; return true; }
    try {
      if (window.claude && window.claude.use) { const p = await Promise.race([window.claude.use('permissions'), new Promise((r) => setTimeout(() => r(null), 4000))]); if (p && p.request) await p.request(['motion']); }
      if (typeof DeviceMotionEvent === 'undefined') return false;
      if (DeviceMotionEvent.requestPermission) { if (await DeviceMotionEvent.requestPermission() !== 'granted') return false; }
    } catch (e) { return false; }
    const ios = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? -1 : 1;
    if (!T.bound) { T.bound = true; addEventListener('devicemotion', (e) => { const g = e.accelerationIncludingGravity; if (!g || g.x === null) return; const r = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180, x = g.x * ios, y = g.y * ios, sx = x * Math.cos(r) + y * Math.sin(r), sy = -x * Math.sin(r) + y * Math.cos(r); const a = Math.atan2(-sx, Math.hypot(sy, g.z)) * 57.3; T.a += (a - T.a) * (T.live ? 0.35 : 1); T.live = true; }); }
    await new Promise((r) => setTimeout(r, 1100)); if (!T.live) return false; T.on = true; T.zero = T.a; return true;
  }

  _key(code) {
    const m = { KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyR: 'reset', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'accept', KeyF: 'pitToggle', KeyE: 'shiftUp', KeyQ: 'shiftDown', KeyX: 'drs', KeyG: 'mode', KeyT: 'radio', KeyV: 'rewind', KeyM: 'status', Backspace: 'back' };
    if (/^Digit[1-9]$/.test(code)) this.events.push('n' + code[5]);
    if (m[code]) this.events.push(m[code]);
  }

  bindTouch(els) {
    const { steer, knob, gas, brake, boost } = els;
    let sid = null, sx = 0;
    const range = () => Math.max(110, steer.clientWidth * 0.36);
    steer.addEventListener('pointerdown', (e) => { sid = e.pointerId; sx = e.clientX; try { steer.setPointerCapture(e.pointerId); } catch (_) { /* synthetic event */ } this.touch.active = true; e.preventDefault(); });
    steer.addEventListener('pointermove', (e) => { if (e.pointerId !== sid) return; const v = clamp((e.clientX - sx) / range(), -1, 1); this.touch.steer = -v; knob.style.transform = `translateX(${v * 46}px)`; });
    const end = (e) => { if (e.pointerId !== sid) return; sid = null; this.touch.steer = 0; knob.style.transform = 'translateX(0)'; };
    steer.addEventListener('pointerup', end); steer.addEventListener('pointercancel', end);
    const hold = (el, set) => {
      const on = (e) => { set(1); el.classList.add('on'); this.touch.active = true; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
      const off = () => { set(0); el.classList.remove('on'); };
      el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
    };
    hold(gas, (v) => { this.touch.gas = v; }); hold(brake, (v) => { this.touch.brake = v; }); hold(boost, (v) => { this.touch.boost = !!v; });
  }

  _pad() {
    if (this.padBlocked) return null;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) if (p && p.connected && p.buttons.length >= 10) return p;
    } catch (e) { this.padBlocked = true; }
    return null;
  }

  poll(dt) {
    const s = this.state, k = this.keys;
    s.shiftUp = false; s.shiftDown = false;
    let steer = 0, thr = 0, brk = 0, boost = false, rev = 0;
    this.lookBack = false; this.lookX = 0;

    // keyboard (steering eases in so taps are gentle)
    const kl = (k.ArrowLeft || k.KeyA ? 1 : 0) - (k.ArrowRight || k.KeyD ? 1 : 0);
    this._kSteer += clamp(kl - this._kSteer, -dt * 3.2, dt * 3.2);
    if (!kl) this._kSteer *= Math.max(0, 1 - dt * 9);
    steer = this._kSteer;
    if (k.ArrowUp || k.KeyW) thr = 1;
    if (k.ArrowDown || k.KeyS) brk = 1;
    if (k.Space || k.ShiftLeft) boost = true;
    if (k.KeyB) this.lookBack = true;

    // touch
    const t = this.touch;
    this._tSteer = (this._tSteer || 0) + (t.steer - (this._tSteer || 0)) * Math.min(1, dt * 12);
    if (Math.abs(this._tSteer) > Math.abs(steer)) steer = Math.sign(this._tSteer) * Math.pow(Math.abs(this._tSteer), 1.5);
    thr = Math.max(thr, t.gas); brk = Math.max(brk, t.brake); boost = boost || t.boost;

    // a button is either on or off, so feed the gas in the way a foot would
    this._gas = thr > (this._gas || 0) ? Math.min(thr, Math.max(0.35, this._gas || 0) + dt * 3.2) : thr; thr = this._gas;

    // tilting the phone
    if (this.tilt.on && this.tilt.live) { const v = clamp((this.tilt.a - this.tilt.zero) / 26, -1, 1), q = Math.abs(v) < 0.05 ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - 0.05) / 0.95, 1.25); if (Math.abs(q) > Math.abs(steer)) steer = -q; }

    // controller
    const p = this._pad();
    this.padConnected = !!p;
    if (p) {
      this.padName = p.id;
      const ax = (i) => { const v = p.axes[i] || 0, a = Math.abs(v); return a < this.deadzone ? 0 : Math.sign(v) * (a - this.deadzone) / (1 - this.deadzone); };
      const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
      const lx = ax(0);
      const ps = -Math.sign(lx) * Math.pow(Math.abs(lx), this.linearity) * this.sensitivity;
      if (Math.abs(ps) > Math.abs(steer)) steer = clamp(ps, -1, 1);
      thr = Math.max(thr, b(7)); brk = Math.max(brk, b(6));
      if (this.menuOpen) this._bHold = true; else if (b(1) < 0.5) this._bHold = false; boost = boost || (b(1) > 0.5 && !this._bHold);
      this.lookX = ax(2); this.lookY = ax(3); this.lookBack = this.lookBack || b(11) > 0.5; this.zoom = b(7) - b(6);
      const edge = (i, name) => { const d = b(i) > 0.5; if (d && !this.prevButtons[i]) this.events.push(name); this.prevButtons[i] = d; };
      edge(0, 'accept'); edge(2, 'shiftDownBtn'); edge(3, 'camera'); edge(9, 'pause'); edge(8, 'reset'); edge(5, 'pitToggle'); edge(4, 'drs'); edge(10, 'rewind');
      edge(12, 'up'); edge(13, 'down'); edge(14, 'left'); edge(15, 'right'); edge(1, 'back');
      this.pad = p;
    }
    for (const e of this.events) { if ((e === 'accept' && !this.menuOpen) || e === 'shiftUp') s.shiftUp = true; if (e === 'shiftDownBtn' || e === 'shiftDown') s.shiftDown = true; }
    if (brk > 0.2 && thr < 0.05 && this._slow) rev = brk;
    s.steer = steer; s.throttle = thr; s.brake = brk; s.boost = boost; s.reverse = rev;
    return s;
  }

  // called by the game so that holding brake at a standstill engages reverse
  setSlow(v) { this._slow = v; }

  rumble(weak, strong, ms = 80) {
    if (!this.rumbleOn || !this.pad) return;
    try { const a = this.pad.vibrationActuator; if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, weakMagnitude: clamp(weak, 0, 1), strongMagnitude: clamp(strong, 0, 1) }); } catch (e) { /* not supported */ }
  }

  take() { const e = this.events; this.events = []; return e; }
}
