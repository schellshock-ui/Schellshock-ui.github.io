// The engineer's voice. Uses Claude's natural voices when the app offers them and falls back to the phone's own voice.
const SAY = [[/\bP(\d+)\b/g, 'P $1'], [/\bDRS\b/g, 'D R S'], [/\b0:(\d\d)\.(\d)\d*/g, '$1 point $2'], [/(\d+):0(\d)\.(\d)\d*/g, '$1 oh $2 point $3'], [/(\d+):(\d\d)\.(\d)\d*/g, '$1 $2 point $3'], [/%/g, ' percent'], [/\bkm\/h\b/g, 'k p h'], [/\+(\d)/g, 'plus $1']];
export const spoken = (t) => SAY.reduce((s, [a, b]) => s.replace(a, b), t);
export class Voice {
  constructor(audio) { this.audio = audio; this.mode = 'natural'; this.on = true; this.tts = undefined; this.until = 0; this.n = 0; }
  // must run inside the first tap: phones only let a page talk after that
  prime() {
    if (this.ready) return; this.ready = true;
    try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); const pick = () => { const v = speechSynthesis.getVoices().filter((x) => /^en/i.test(x.lang)); this.local = v.find((x) => /daniel|arthur|oliver/i.test(x.name)) || v.find((x) => /en[-_]GB/i.test(x.lang)) || v[0] || null; this.local2 = v.find((x) => x !== this.local && /en[-_](GB|AU|IE)/i.test(x.lang)) || v.find((x) => x !== this.local) || null; }; pick(); speechSynthesis.onvoiceschanged = pick; } } catch (e) { /* no phone voice */ }
    (async () => { try { this.tts = window.claude && window.claude.use ? await window.claude.use('tts') : null; } catch (e) { this.tts = null; } })();
  }
  get busy() { return performance.now() < this.until; }
  _duck(ms, tv) { this.until = performance.now() + ms; this.audio.duck(0.55); clearTimeout(this._d); this._d = setTimeout(() => { this.audio.duck(1); if (!tv) this.audio.squelch(); }, ms); }
  // quick: spotter calls need no delay, so they always use the phone's voice
  say(text, quick = false, tv = false) {
    if (!this.on || this.mode === 'off' || !this.ready) return; const t = spoken(text), id = ++this.n, ms = 500 + t.length * 58;
    if (!quick && !tv) this.audio.squelch(); this._duck(ms, tv);
    if (!quick && this.mode === 'natural' && this.tts) { try { speechSynthesis.cancel(); } catch (e) { /* none */ } Promise.resolve().then(() => this.tts.speak(t, { voice: tv ? 'buttery' : 'rounded', rate: tv ? 1.3 : 1.18, language: 'en' })).catch((e) => { if (id !== this.n) return; if (!/abort|replac|interrupt/i.test(String(e && (e.name + e.message)))) { this.fails = (this.fails || 0) + 1; if (this.fails > 2) this.tts = null; this._phone(t, false, tv); } }); }
    else this._phone(t, quick, tv);
  }
  _phone(t, quick, tv) { try { const s = window.speechSynthesis; if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(t); const v = tv && this.local2 ? this.local2 : this.local; if (v) u.voice = v; u.lang = 'en-GB'; u.rate = quick ? 1.3 : tv ? 1.2 : 1.12; u.pitch = tv ? 1.08 : 0.92; s.speak(u); } catch (e) { /* silent */ } }
  stop() { this.n++; try { if (window.speechSynthesis) speechSynthesis.cancel(); if (this.tts && this.tts.stop) this.tts.stop(); } catch (e) { /* nothing playing */ } }
}
