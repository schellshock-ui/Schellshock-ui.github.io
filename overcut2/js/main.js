// OVERCUT: boot, main loop, cameras, menus.
import * as THREE from 'three';
import { Broadcast } from './post.js';
import { Cockpit, CK } from './cockpit.js';
import { DRIVERS, TEAMS, DIFFICULTY, QUALITY, COMPOUNDS, STEERING, ASSIST, SLIDE, BRAKING, SEASON, isSlick } from './config.js';
import { Effects } from './fx.js';
import { drawScreens } from './buildings.js';
import { Debris } from './debris.js';
import { SafetyCar, Podium } from './scenery.js';
import { SkidMarks, Storm } from './world.js';
import { PitCrews } from './crew.js';
import { Spotter } from './spot.js';
import { Trackside } from './life.js';
import { freshRec, addRace, check, renderRecords } from './records.js';
import { Engineer } from './engineer.js';
import { Voice } from './voice.js';
import { Comms } from './comms.js';
import { advice } from './answers.js';
import { Cloud } from './cloud.js';
import { Commentator } from './commentary.js';
import { CHALLENGES, medal, MEDAL } from './challenges.js';
import { Ghost } from './ghost.js';
import { dailyFor, pros, today, Board } from './daily.js';
import { newCar, stepCar } from './physics.js';
import { Replay } from './replay.js';
import { Rewind } from './rewind.js';
import { makeCode, readCode } from './savecode.js';
import * as Career from './career.js';
import { U, NUM_SPOT, clamp, lerp, smooth } from './shared.js';
import { Track, CIRCUITS, SPONSORS, heightAt } from './track.js';
import { SkySystem, PRESETS } from './sky.js';
import { loadCarAssets, makeLiveryMaterial, makeWheelMaterial, applyLivery, CarVisual, letteringTexture } from './car.js';
import { Race } from './race.js';
import { boxX, makeDriver, aiControl } from './ai.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { Hud, fmtTime } from './hud.js';

const $ = (id) => document.getElementById(id);
const TEST = !!window.__TEST;
const coarse = matchMedia('(pointer:coarse)').matches;
const onTv = /smart-?tv|smarttv|tizen|web0s|webos|hbbtv|netcast|viera|bravia|googletv|google tv|android tv|aft[a-z]|crkey|roku|appletv/i.test(navigator.userAgent);      // browsers built into a TV have very little graphics power

// ------------------------------------------------------------------ settings
const OLD_KEY = 'apexgp.settings2', KEY = 'overcut2.settings';
const defaults = { laps: 5, grid: 12, diff: 'Pro', tyre: 'medium', gears: 'Auto', time: 15.2, quality: coarse ? 'Medium' : 'High', team: 0, sound: 'on', nextTyre: 'medium', cam: 1, track: 0, weather: 'Dry', assist: 'Full', steering: 'Normal', braking: '', crLaps: 0, cars: 20, tab: 'quick', career: null, look2: 0, sec: 'race', quali: 'on', safety: 'on', damage: 'Full', line: 'auto', units: /^en-(US|GB)/.test(navigator.language || '') ? 'mph' : 'km/h', engineer: 'on', voice: 'natural', chal: 0, medals: {}, slide: 'Full', rewind: '3', sim: 'on', res: 'Sharp', perf: onTv ? 'Smooth' : 'Normal', tuned: null, clock: 'off', daily: null, dName: '', formation: 'off', adapt: 'off', redflag: 'on', comment: 'on', tvpit: 'on', autohl: 'on', cockpit: 'Eye', talk: 1, spotter: 'on', intro: 'on', fps: 'on', livOn: 'off', livPat: 0, livFin: 'Metallic', liv: { c1: '#1b2cff', c2: '#0a0d14', c3: '#ff5a1f', name: 'OVERCUT', no: 77 }, stewards: 'on', drsMode: 'Auto', tilt: 'off', heli: 'on', tags: 'on', ersMode: 1, ghostSrc: 'mine', setup: { wing: 5, susp: 5, bias: 5 }, rec: null };
let settings = { ...defaults }, hadLocal = false;
try { const t = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY); hadLocal = !!t; Object.assign(settings, JSON.parse(t || '{}')); } catch (e) { /* storage unavailable */ }
{ const d = window.claude && window.claude.hot && window.claude.hot.data; if (d && d.stamp && d.stamp > (settings.stamp || 0)) { Object.assign(settings, d); hadLocal = true; } }
if (!settings.v2) { settings.v2 = 1; settings.look2 = 1; settings.weather = 'Dry'; settings.time = 15.2; settings.tyre = settings.nextTyre = 'medium'; settings.cam = 1; settings.cockpit = 'Eye'; settings.tuned = null; if (settings.diff === 'Rookie') settings.diff = 'Pro'; settings.braking = 'Some'; if (coarse && settings.quality === 'Low') settings.quality = 'Medium'; }
if (!settings.braking) settings.braking = settings.diff === 'Rookie' ? 'Some' : 'Off';
if (!settings.rec) settings.rec = freshRec(); settings.setup = { ...defaults.setup, ...settings.setup }; if (settings.liv.name === 'APEX') settings.liv.name = 'OVERCUT'; settings.tilt = 'off';       // the motion sensor has to be asked for again on every visit
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => settings);
const progress = () => JSON.stringify([settings.career, settings.rec, settings.medals]);
let cloud = null, lastProg = progress(), pending = null;
const save = () => {
  const p = progress(); if (p !== lastProg) { lastProg = p; settings.stamp = Date.now(); if (cloud) cloud.push(); }
  const text = JSON.stringify(settings), put = () => localStorage.setItem(KEY, text);
  try { put(); } catch (e) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('apexgp.ghost.')) localStorage.removeItem(k); put(); } catch (e2) { /* no storage here: the account copy still works */ } }      // full: your career matters more than old ghost laps
};

// ------------------------------------------------------------------ renderer
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
canvas.addEventListener('webglcontextlost', () => { if (document.hidden) return; settings.res = settings.res === 'Max' ? 'Sharp' : 'Standard'; save(); });      // too much for this phone: come back one step softer
canvas.addEventListener('webglcontextrestored', () => location.reload());      // the phone took the graphics memory away: start clean, progress is already saved
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.25, 3000);
const pickQuality = () => (settings.perf === 'Smooth' ? { ...QUALITY.Low, dpr: 1 } : QUALITY[settings.quality] || QUALITY.Medium);
let quality = pickQuality();
let composer = null, bloom = null, resScale = 1;

function buildComposer() {
  if (composer) { composer.dispose(); composer = null; }
  // bloom needs float render targets; fall back to direct rendering where they are missing
  const ext = renderer.extensions;
  if (!quality.bloom || !renderer.capabilities.isWebGL2 || !(ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float'))) return;
  composer = new Broadcast(renderer, scene, camera, quality);
  bloom = composer.bloom;
}
const RES = { Standard: 0, Sharp: 2.1, Max: 3 };      // sharpness on phones with a dense screen; autoTune still eases it down when a race runs slow
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Math.max(quality.dpr, settings.perf === 'Smooth' ? 0 : RES[settings.res] || 0)) * resScale);
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.far = quality.far; camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h, renderer.getPixelRatio());
}
addEventListener('resize', resize);

// ------------------------------------------------------------------ world
const track = new Track();
const race = new Race(track);
const input = new Input();
const audio = new GameAudio();
const replay = new Replay(), ghost = new Ghost(), rewind = new Rewind();
let tvc, skids, storm, voice, comms, spotter, trackside, crew, debris, safetyCar, podium, engineer, ghostCar, gridOrder = null;
let ck = null, sky, hud, fx, texSet, visuals = [], liveries = [], wheelMat;
const state = { mode: 'loading', paused: false, camMode: settings.cam | 0, acc: 0, finishT: 0, orbit: 0, tvSpot: -1, shake: 0 };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
let tvSpots = [];

let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  resize();
  const tl = new THREE.TextureLoader();
  let done = 0; const total = 10;
  const tick = () => { done++; $('barFill').style.width = `${Math.round(done / total * 100)}%`; };
  const T = (f) => tl.loadAsync('assets/' + f).then((t) => { tick(); return t; });
  const [asphalt, asphaltN, grass, gravel, cars] = await Promise.all([T('asphalt.jpg'), T('asphalt_n.jpg'), T('grass.jpg'), T('gravel.jpg'), loadCarAssets('assets/', tick)]);
  $('loadTxt').textContent = 'Building the circuit';
  try { await Promise.race([Promise.all([document.fonts.load('italic 900 60px Archivo'), document.fonts.load('800 60px Archivo')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* fall back to the system font */ }
  await new Promise((r) => setTimeout(r, 30));
  texSet = { asphalt, asphaltN, grass, gravel };
  track.load(wantedTrack()); track.build(scene, texSet, quality);
  skids = new SkidMarks(scene); storm = new Storm(scene); fx = new Effects(scene); debris = new Debris(scene, cars.lods.hi.wheels.fl, new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.85 })); safetyCar = new SafetyCar(scene); podium = new Podium(scene); trackside = new Trackside(scene); spotter = new Spotter(scene); trackside.build(track, !!quality.tufts);
  sky = new SkySystem(scene, renderer, track);
  sky.setShadowQuality(quality.shadow);
  sky.onEnv = (t) => { roadEnv(t); for (const m of [...liveries, wheelMat]) { if (!m) continue; m.envMap = t; m.envMapIntensity = sky.carEnv; m.needsUpdate = m.envMap !== t; } for (const m of CK.mats) { if (!m.envMap) m.needsUpdate = true; m.envMap = t; m.envMapIntensity = sky.carEnv * 0.8; } };
  liveries = Array.from({ length: 20 }, () => makeLiveryMaterial(cars, TEAMS[0]));       // one per car, because every car has its own number
  wheelMat = makeWheelMaterial(cars); crew = new PitCrews(scene, cars, wheelMat);
  for (let i = 0; i < 20; i++) { const v = new CarVisual(cars, liveries[i], wheelMat, scene); v.bodyMat = liveries[i]; visuals.push(v); }
  { const g = cars.lods.lo.body.clone().translate(0, 0, 1.9), mat = makeLiveryMaterial(cars, TEAMS[0]); mat.userData.livery.uSplit.value = -1; mat.side = THREE.DoubleSide; liveries.push(mat); debris.rear = { geo: g, mat, paint: (id) => { const c = race.cars.find((q) => q.id === id); if (c) { const mine = c.isPlayer && myLivery(); applyLivery(mat, mine || TEAMS[c.team], mine ? settings.liv.no : c.number, SPONSORS[c.team % SPONSORS.length]); mat.userData.livery.uBrk.value.set(1, 0, 0, 0); } } }; }
  { // see-through ghost of your best lap
    const gm = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.22, depthWrite: false }); ghostCar = new CarVisual(cars, gm, gm, scene); ghostCar.setLOD(1); ghostCar.root.visible = false; ghostCar.blob.visible = ghostCar.contact.visible = false; ghostCar.lightMat.transparent = true; ghostCar.lightMat.opacity = 0; ghostCar.ringMat.opacity = 0.1; ghostCar.root.traverse((o) => { if (o.material === ghostCar.rimMat || o.castShadow) o.visible = false; }); for (const d of ghostCar.drivers) d.root.visible = false;
  }
  CK.grv.value = gravel; ck = new Cockpit({ b: visuals[0].lods[0].wheels ? visuals[0].lods[0].group.children[0] : null, g: visuals[0].root }, { c: '#c4000f', c2: '#ffd21a' }, renderer); seat = visuals[0]; await sky.vol.load('assets/n3.bin').catch(() => {});
  placeCameras(); lightenTrack(); for (const L of Object.values(cars.lods)) { lighten(L.body); for (const w of Object.values(L.wheels)) lighten(w); }
  hud = new Hud(track); voice = new Voice(audio); hud.onRadio = (t, kind) => { if (kind === 'eng' && settings.voice !== 'off') voice.say(t); else audio.radio(); };
  engineer = new Engineer((t, asked) => { if (asked) hud.answer('Engineer', t); else if (settings.engineer !== 'off') hud.radio('Engineer', t, 'eng'); });
  tvc = new Commentator((t) => { const e = $('cap'); e.textContent = t; e.className = 'show'; state.capT = Math.max(2.6, t.length * 0.06); if (settings.voice !== 'off') voice.say(t, false, true); }, () => voice.busy);
  comms = new Comms($('comms'), radioPick); $('flag').addEventListener('pointerdown', (e) => { if (race.state === 'form') { e.preventDefault(); race.endForm(); } }); $('radioBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); if (comms.open) comms.close(); else openRadio(); });
  buildComposer(); resize();
  sky.setTime(settings.time); sky.refreshEnv();
  setupRace();
  bindUi();
  showMenu();
  cloud = new Cloud(() => settings, (got) => {
    const keep = { quality: settings.quality, res: settings.res, perf: settings.perf, tuned: settings.tuned, units: settings.units, sound: settings.sound }; pending = { ...got, ...keep }; if (state.mode === 'menu' || state.title) showMenu(); try { localStorage.setItem(KEY, JSON.stringify({ ...settings, ...(pending || {}) })); } catch (e) { /* fine */ }
  }, (st) => { $('saveState').textContent = st === 'cloud' ? 'Progress is saved to your Claude account' : 'Progress is saved on this device'; });
  cloud.after = () => { if (cloud.owner && !settings.giftA) offerRestore(); }; cloud.start(hadLocal);
  if (TEST) $('loading').hidden = true; else { state.title = true; stepFrame(0.016); $('bar').hidden = true; $('loadTxt').hidden = true; $('enter').hidden = false; }
  if (!TEST) requestAnimationFrame(frame);
  window.__apex = { heightAt, race, track, sky, state, settings, scene, camera, renderer, frame: stepFrame, startRace, input, visuals, setQuality, liveries,
    fx, rewind, openRewind, closeRewind, replay, hud, Career, go, debris, podium, startPodium, showQuali, syncMenu, ghost, engineer, voice, comms, tvc, chal, cloud, save, offerRestore, endChallenge, openInterview, audio, storm, skids, paint, showResults, startReplay, showMenu, setupRace, trackside, startHighlights, openPhoto, closePhoto, startPractice, enter, auto(pace = 0.97) { state.autopilot = makeDriver(pace, 42); },
    sim(seconds) { const inp = {}; for (let i = 0; i < seconds * 120; i++) { if (state.autopilot) aiControl(race.player, state.autopilot, track, race.cars, 1 / 120, inp, race.raceTime); race.step(1 / 120, inp); if (race.state !== 'grid') replay.record(1 / 120, race); } state.snap = true; } };
}

// ---- move everything to another phone or to the website
function bindSaveCode() {
  const box = $('svCode'), say = (t) => { $('svNote').textContent = t; }; let ready = null;
  $('svCopy').addEventListener('click', async () => {
    save(); ready = null; $('svLoad').textContent = 'Load code'; let c; try { c = await makeCode(settings); } catch (e) { say('The code could not be made on this device.'); return; }
    box.value = c; try { await navigator.clipboard.writeText(c); say('Copied. Open the other version, go to Records and paste it there.'); } catch (e) { box.focus(); box.select(); say('Copy the whole code from the box, then paste it in the other version.'); }
  });
  box.addEventListener('input', () => { ready = null; $('svLoad').textContent = 'Load code'; say(''); });
  $('svLoad').addEventListener('click', async () => {
    if (ready) { const s = ready; ready = null; for (const k of ['quality', 'res', 'sound', 'perf', 'tuned']) s[k] = settings[k]; s.tilt = 'off'; pending = s; showMenu(); settings.stamp = Date.now(); save(); if (cloud) cloud.push(); box.value = ''; $('svLoad').textContent = 'Load code'; say('Loaded. Your career is ready.'); return; }
    const s = await readCode(box.value); if (!s) { say(box.value.trim() ? 'That code is not complete. Copy it again and paste all of it.' : 'Paste a save code in the box first.'); return; }
    ready = s; const c = s.career; say(`${c ? `This code has a career with ${(c.cash || 0).toLocaleString()} credits. ` : ''}It replaces the career and settings here. Tap Replace mine to load it.`); $('svLoad').textContent = 'Replace mine';
  });
}
// one-time repair for a career that was lost to the reload bug
function offerRestore() {
  if (state.title || state.mode !== 'menu') { setTimeout(offerRestore, 700); return; } if (settings.giftA) return;
  $('restore').hidden = false;
  for (const b of $('restore').querySelectorAll('[data-n]')) b.onclick = () => { settings.career = Career.restore(settings.career, settings.team | 0, +b.dataset.n, 25000); settings.giftA = 1; settings.tab = 'career'; settings.sec = 'weekend'; settings.rec.wins = Math.max(settings.rec.wins, +b.dataset.n); $('restore').hidden = true; state.kind = 'race'; gridOrder = null; setupRace(); showMenu(); save(); };
}
// title screen: the film plays until the first tap, which also unlocks sound
function enter() { if (!state.title) return; state.title = false; audio.start(); voice.prime(); audio.setVolume(0); const l = $('loading'); l.classList.add('go'); setTimeout(() => { l.hidden = true; const v = $('film'); v.pause(); v.removeAttribute('src'); v.load(); }, 520); }
{ const v = $('film'); let again = 0; const kick = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  v.addEventListener('error', () => { if (again++) return; fetch('assets/film.mp4').then((r) => r.blob()).then((b) => { v.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); kick(); }).catch(() => {}); });      // some browsers refuse to stream: hand them the whole file
  for (const e of ['playing', 'timeupdate']) v.addEventListener(e, () => { if (!v.paused) v.classList.add('on'); }); v.muted = true; kick(); $('loading').addEventListener('click', () => { if (state.title) enter(); else kick(); }); }

function placeCameras() {
  tvSpots = [];
  for (let i = 12, k = 0; i < track.n; i += 46, k++) {
    const low = k % 4 !== 3, side = track.kappa[i] > 0 ? -1 : 1, d = side * ((side > 0 ? track.wl[i] : track.wr[i]) + (low ? -1.7 : 2)) * (track.onStraight(i) && side > 0 ? 0.42 : 1);
    const x = track.px[i] + track.nx[i] * d, z = track.pz[i] + track.nz[i] * d;
    if (track.seaAt(x, z) > 0.4) continue; tvSpots.push({ i, pos: new THREE.Vector3(x, heightAt(x, z, i) + (low || track.tun[i] ? 0.8 : 9), z) });
  }
}
// a wet road mirrors the sky and the floodlights
function roadEnv(t) { const m = track.roadMat; if (t && m.envMap !== t) { if (!m.envMap) m.needsUpdate = true; m.envMap = t; } m.envMapIntensity = lerp(scene.environmentIntensity, sky.night > 0.5 ? 0.9 : 0.2, U.uWet.value);
  for (const q of track.shiny) { if (t && q.envMap !== t) { if (!q.envMap) q.needsUpdate = true; q.envMap = t; } q.envMapIntensity = lerp(0.42, 0.8, sky.night); } }

const chal = () => (settings.tab === 'challenge' ? settings.sec === 'daily' ? dailyDef() : CHALLENGES[settings.chal | 0] : null);
let dDef = null; const dailyDef = () => { const d = today(); if (!dDef || dDef.date !== d) dDef = dailyFor(d); return dDef; }, board = new Board();
const DAILY_CAR = { ...DIFFICULTY.Pro, grip: 1.03 };
const lighten = (g) => { if (!g || g.userData.light) return; g.userData.light = 1; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); const drop = function () { this.array = new this.array.constructor(0); }; for (const a of Object.values(g.attributes)) if (a.isBufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(drop); if (g.index) g.index.onUpload(drop); };
const lightenTrack = () => track.group.traverse((o) => { if (o.geometry && !o.isInstancedMesh) lighten(o.geometry); });
const inCareer = () => settings.tab === 'career';
const round = () => SEASON[settings.career.round];
const isRace = () => session() === 'race' || session() === 'sprint';
const wantedTrack = () => (chal() ? chal().track : inCareer() && settings.career ? round().track : settings.track | 0);
function ensureTrack() {
  Career.syncTeam(inCareer() ? settings.career : null, { ...settings.liv, pat: settings.livPat, fin: settings.livFin }); const T9 = TEAMS[Career.OWN], sig = T9.name + T9.c1 + T9.c2 + T9.c3, k = wantedTrack(); if (track.sig === undefined) track.sig = sig; if (track.id === k && track.sig === sig) return; track.sig = sig;
  track.dispose(); track.load(k); track.build(scene, texSet, quality);
  lightenTrack(); placeCameras(); trackside.build(track, !!quality.tufts); lampOrder.length = 0; hud._buildMap(); sky.setTime(sky.time); sky.refreshEnv(); if (sky.envRT) roadEnv(sky.envRT.texture);
}

const session = () => (chal() ? 'race' : settings.tab === 'trial' ? 'trial' : state.kind || 'race');
const myLivery = () => { const t = TEAMS[inCareer() && settings.career ? settings.career.team : settings.team | 0]; if (settings.livOn !== 'on' && !(inCareer() && settings.career && settings.career.own)) return null; const l = settings.liv; return { ...t, c1: l.c1, c2: l.c2, c3: l.c3, pattern: +settings.livPat, finish: settings.livFin, mark: l.name || 'APEX' }; };
const HELMETS = ['#f4f4f2', '#ffd21a', '#e8262a', '#1fa2ff', '#39ff14', '#ff7a00', '#ff5fb0', '#0fd6c0', '#111318', '#8a5cff'];
function suitUp(v, c, T) { const col = new THREE.Color(T.c1), k = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b > 0.32; for (const d of v.drivers) d.paint(T.c1, T.c3, HELMETS[(c.number * 7 + c.team) % HELMETS.length], letteringTexture((T.mark || T.name.split(' ')[0]).toUpperCase(), c.number, ''), k ? '#0b0c10' : '#ffffff'); }
function paint() { for (const c of race.cars) { const mine = c.isPlayer && myLivery(); suitUp(visuals[c.id], c, mine || TEAMS[c.team]); applyLivery(liveries[c.id], mine || TEAMS[c.team], mine ? settings.liv.no : c.number, SPONSORS[c.team % SPONSORS.length]); } hud.custom = myLivery(); if (ck) { const T = myLivery() || TEAMS[race.player.team], a = new THREE.Color(T.c1), b = new THREE.Color(T.c3); ck.paint(a, b); } }

function setupRace() {
  if (inCareer()) settings.career = settings.career ? Career.upgradeSave(settings.career) : Career.newCareer(settings.team | 0);
  ensureTrack();
  const cr = inCareer() ? settings.career : null, r = cr ? round() : null;
  const h = chal(), weather = h ? h.weather : r ? r.weather : settings.weather, key = h ? 'h' + h.id : cr ? `${cr.season}.${cr.round}` : 'quick', soaked = weather === 'Rain' || weather === 'Storm';
  if (state.tyreKey !== key) { state.tyreKey = key; if (!h && soaked === isSlick(settings.tyre)) settings.tyre = soaked ? 'inter' : 'medium'; }
  if (h) { if (Math.abs(sky.time - h.time) > 0.01) sky.setTime(h.time); } else if (r && Math.abs(sky.time - r.time) > 0.01) sky.setTime(r.time); else if (!r && Math.abs(sky.time - settings.time) > 0.01) sky.setTime(settings.time);
  race.setup({
    slide: SLIDE[settings.slide], sim: settings.sim === 'off' ? 0 : 1, setup: h && h.daily ? { wing: 5, susp: 5, bias: 5 } : settings.setup, stewards: settings.stewards !== 'off', drsAuto: settings.drsMode !== 'Manual',
    laps: h ? h.laps : session() === 'trial' ? 999 : session() === 'quali' ? 1 : session() === 'practice' ? 3 : session() === 'sprint' ? clamp(Math.round((settings.crLaps || r.laps) * 0.45), 2, 8) : r ? settings.crLaps || r.laps : settings.laps | 0, gridPos: h ? h.grid || 1 : cr ? Career.gridFor(cr) : settings.grid | 0, playerTeam: cr ? cr.team : settings.team | 0,
    difficulty: h && h.daily ? { ...(DIFFICULTY[settings.diff] || DAILY_CAR), grip: 1.03 } : DIFFICULTY[settings.diff] || DIFFICULTY.Pro, compound: h ? h.tyre : settings.tyre, count: h ? h.cars || 1 : cr ? 20 : settings.cars | 0, weather,
    roster: cr ? cr.roster : null, rivals: cr ? Career.raceRivals(cr) : {}, upgrades: cr ? cr.up : null, rivalBoost: cr ? Career.rivalBoost(cr) : 0, steerK: STEERING[settings.steering] || 1, assist: ASSIST[settings.assist], brakeHelp: BRAKING[settings.braking],
    damage: { Off: 0, Light: 1, Full: 2 }[settings.damage], safety: settings.safety !== 'off', solo: h ? !!h.solo : !isRace(), formation: !h && settings.formation === 'on', adapt: settings.adapt === 'on', red: settings.redflag !== 'off', gridOrder: session() === 'race' ? gridOrder || (cr && Career.sprintGrid(cr)) : session() === 'sprint' ? gridOrder : null,
  });
  if (h) { const p = race.player; if (h.wear) p.wear = h.wear; if (h.wet) { track.wet = h.wet; for (const c of race.cars) if (!c.isPlayer) c.compound = 'inter'; } if (h.cars === 2) { const d = race.drivers[race.cars.find((c) => !c.isPlayer).id]; d.pace = Math.min(1.01, d.pace * 1.012); d.guts = 1; } if (h.ref && !h.daily) state.refLap = refLap(0.985, 0.65); if (h.daily && !h.ref) h.ref = refLap(1.02, 1); if (h.pit) { p.x = -446; p.z = 0; p.u = 42; p.gear = 4; p.pitRequest = true; track.locate(p.x, p.z, -1, p._l); p.idx = p._l.i; p.d = p._l.d; } }
  { const a = h ? h.time : r ? r.time : settings.time; state.t0 = a; state.t1 = h ? a : r && r.to && isRace() ? r.to : settings.clock === 'on' && isRace() && !(r && r.to) ? a + 2.6 : a; state.clkT = 0; race.clock = a; }
  const rv = cr && Career.mainRival(cr); hud.rival = rv ? rv.name : null; state.rvAhead = null; state.rvT = 0;
  hud.units = settings.units; hud.clear(); tvc.reset(); $('cap').className = ''; state.react = 9; engineer.reset(); engineer.talk = settings.talk | 0; voice.mode = settings.voice; voice.on = settings.sound !== 'off'; voice.stop(); comms.close(); debris.clear(); if (crew) crew.reset(); podium.hide(); safetyCar.away = 0; state.intro = 0; document.body.classList.toggle('nofps', settings.fps === 'off');
  if (cr) race.player.powerMul *= 1 + (TEAMS[cr.team].pace - 0.99) * 2.2;                         // a stronger team gives you a stronger car
  race.player.mode = settings.ersMode | 0; state.hl = []; state.led = 0; state.passes = 0; state.lastPos = 0; state.focus = null; state.hlp = null;
  rewind.reset(); state.rw = null; state.rwHold = 0; state.rwLeft = canRewind() ? +settings.rewind : 0; document.body.classList.remove('rwon'); $('rwd').hidden = true; hud.cpT = 0; $('carp').className = ''; document.body.classList.remove('carp');
  ghost.open(track.id, race.track.wet > 0.3, settings.ghostSrc);
  replay.reset(); if (fx) fx.clear(); if (skids) skids.clear(); sky.setRain(race.rain); sky.fog = race.fog * 0.8; state.tally = null;
  race.player.autoGears = settings.gears !== 'Manual';
  race.player.nextCompound = settings.nextTyre = h ? h.tyre : settings.tyre;
  state.showLine = settings.line === 'on' || (settings.line !== 'off' && !!(DIFFICULTY[settings.diff] || DIFFICULTY.Pro).line);
  for (const v of visuals) v.root.visible = false;
  for (const c of race.cars) { const v = visuals[c.id]; v.root.visible = true; for (const L of v.lods) L.group.children[0].material = liveries[c.id];  v._brk = 0; c._lit = 0; v.clean(); c.slopeF = 0; c.slopeS = 0; }
  paint(); state.acc = 0; state.finishT = 0; state.tvSpot = -1;
  snapCamera();
}

function setQuality(name) {
  settings.quality = name; quality = pickQuality(); const known = settings.tuned && settings.tuned.k === tuneKey() ? settings.tuned : null; resScale = known ? known.s : 1; Object.assign(tune, { slow: 0, good: 0, cap: known ? Math.min(1, known.s + 0.09) : 1, tier: known ? known.t : 0 });
  sky.setShadowQuality(quality.shadow);
  for (const t of [track.roadMat.map, track.roadMat.normalMap]) { t.anisotropy = quality.aniso; t.needsUpdate = true; }
  buildComposer(); resize(); if (tune.tier) setTier(tune.tier); save();
}

// ------------------------------------------------------------------ menus
function seg(el, value, onPick) {
  const mark = () => { for (const b of el.children) b.classList.toggle('sel', b.dataset.v === String(value())); };
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; audio.start(); onPick(b.dataset.v); mark(); });
  mark(); return mark;
}
const marks = [];
const clockTxt = (t) => { const h = Math.floor(t) % 24, m = Math.round((t - Math.floor(t)) * 60) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
function setTime(t, fromSlider) {
  settings.time = t; sky.setTime(t); state.t0 = state.t1 = race.clock = t;
  for (const id of ['timeSlider', 'timeSlider2']) if (fromSlider !== id) $(id).value = t;
  $('clock').textContent = $('clock2').textContent = clockTxt(t);
  for (const m of marks) m();
  save();
}

// one small map per circuit for the event page
function trackCards() {
  $('trackCards').innerHTML = CIRCUITS.map((c, i) => {
    const p = new THREE.CatmullRomCurve3(c.ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal').getPoints(110), xs = p.map((q) => q.x), zs = p.map((q) => -q.z), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
    return `<button data-v="${i}"><svg viewBox="-8 -8 ${(w / 5 + 16).toFixed(0)} ${(h / 5 + 16).toFixed(0)}"><path d="M${p.map((q) => `${((q.x - x0) / 5).toFixed(0)} ${((-q.z - z0) / 5).toFixed(0)}`).join('L')}Z"/></svg><b>${c.name}</b></button>`; }).join('');
}
// LB, X or the DRS button. The first press while DRS is on Auto hands the wing over to you.
function pressDrs() {
  const p = race.player; if (state.mode !== 'race' || p.finished || p.autoPit) return false;
  if (!race.drsAuto) return true;
  race.drsAuto = false; settings.drsMode = 'Manual'; save(); for (const f of marks) f(); hud.message('DRS is yours now. Change it back in the pause menu', 3000);
  return !p.drsOn;                                                        // already open: leave it open
}
function openRadio() { const p = race.player; if (state.mode !== 'race' || state.paused || state.intro > 0 || p.retired || p.finished) return; comms.rival = hud.rival; comms.show(race); audio.beep(900, 0.03, 0.04); }
function radioPick(id) {
  const p = race.player;
  if (id === 'status') { hud.status(12); return; } if (id === 'nose') { p.fixWing = p.fixWing === false; engineer.say(p.fixWing ? 'Copy. If the nose is damaged we change it at the stop.' : 'Copy. We leave the nose on, tires only. Quicker stop.', true); return; }
  if (id === 'less' || id === 'more') { settings.talk = clamp((settings.talk | 0) + (id === 'less' ? -1 : 1), 0, 2); settings.engineer = 'on'; engineer.talk = settings.talk; save(); for (const m of marks) m(); engineer.say(['Copy. Only the important calls.', 'Copy. I will keep you posted.', 'Copy. I will talk you through everything.'][settings.talk], true); return; }
  if (id === 'box' && chal() && chal().noPit) { engineer.say('No stops allowed in this one. Make them last.', true); return; }
  if (id === 'box') { if (p.autoPit || p.inPit) { engineer.say('You are already in the pits.', true); return; } p.pitRequest = !p.pitRequest; engineer.say(p.pitRequest ? `Box this lap. ${{ soft: 'Softs', medium: 'Mediums', hard: 'Hards', inter: 'Intermediates', wet: 'Full wets' }[p.nextCompound || p.compound]} are ready.` : 'Copy, stop cancelled. Stay out.', true); return; }
  if (id.startsWith('t:')) { p.nextCompound = settings.nextTyre = id.slice(2); save(); for (const m of marks) m(); }
  engineer.ask(id, race, { rival: hud.rival });
}
// spotter: tells you when a car sits beside you, where a mirror would not help
const side = { l: 0, r: 0, L: false, R: false, t: 0 };
function sideCars(dt, on) {
  const p = race.player; let l = false, r = false; if (on && Math.abs(p.u) > 12 && !p.inPit) { const fx = Math.sin(p.psi), fz = Math.cos(p.psi); for (const c of race.cars) { if (c === p || c.removed || c.retired) continue; const dx = c.x - p.x, dz = c.z - p.z, f = dx * fx + dz * fz, s = -dx * fz + dz * fx; if (f > -6.5 && f < 3.8 && Math.abs(s) < 5.5 && Math.abs(s) > 1.2) { if (s > 0) r = true; else l = true; } } }
  side.l = l ? 0.7 : side.l - dt; side.r = r ? 0.7 : side.r - dt; side.t -= dt; const L = side.l > 0, R = side.r > 0;
  if (L !== side.L) $('sideL').className = L ? 'on' : ''; if (R !== side.R) $('sideR').className = R ? 'on' : '';
  if (on && settings.spotter !== 'off' && settings.engineer !== 'off' && !voice.busy) { if ((L && !side.L || R && !side.R) && side.t <= 0) { voice.say(L && R ? 'Three wide' : L ? 'Car left' : 'Car right', true); side.t = 2.5; side.said = true; } else if (!L && !R && (side.L || side.R) && side.said) { voice.say('Clear', true); side.said = false; } }
  side.L = L; side.R = R;
}
function setMode(m) { race.player.mode = settings.ersMode = clamp(m, 0, 2); save(); for (const f of marks) f(); if (state.mode === 'race') hud.message('Battery: ' + ['save, charging faster', 'balanced', 'attack, extra power'][settings.ersMode], 1800); }
function setupInfo() { const s = settings.setup, w = s.wing - 5; for (const [id, k] of [['suWing', 'wing'], ['suSusp', 'susp'], ['suBias', 'bias']]) $(id).value = s[k]; const top = Math.round(-w * 1.5 * (settings.units === 'mph' ? 1 : 1.6)); $('suInfo').textContent = `Top speed ${top >= 0 ? '+' : ''}${top} ${settings.units}, cornering grip ${w >= 0 ? '+' : ''}${(w * 1.6).toFixed(0)}% from the wings. Used in every session, career included.`; }
function ghostInfo(t) { $('ghInfo').textContent = t || (ghost.best ? `Your best here is ${fmtTime(ghost.best.t)}.` : 'Set a lap to get a ghost and a code to share.') + (ghost.friend ? ` Friend's lap ${fmtTime(ghost.friend.t)}.` : ''); $('ghCopy').disabled = !ghost.best; }

function bindUi() {
  trackCards();
  for (const [id, k] of [['suWing', 'wing'], ['suSusp', 'susp'], ['suBias', 'bias']]) $(id).addEventListener('input', (e) => { settings.setup[k] = +e.target.value; setupInfo(); save(); if (state.mode === 'menu') setupRace(); });
  $('setPre').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; const [wing, susp, bias] = b.dataset.p.split(',').map(Number); settings.setup = { wing, susp, bias }; setupInfo(); save(); setupRace(); });
  $('ghCopy').addEventListener('click', async () => { const c = ghost.code(); if (!c) return; try { await navigator.clipboard.writeText(c); ghostInfo('Copied. Send it to a friend and they can race your ghost.'); } catch (e) { $('ghBox').hidden = false; $('ghCode').value = c; $('ghCode').select(); ghostInfo('Copy the code below and send it to a friend.'); } });
  $('ghPaste').addEventListener('click', () => { $('ghBox').hidden = !$('ghBox').hidden; $('ghCode').value = ''; if (!$('ghBox').hidden) $('ghCode').focus(); });
  $('ghCode').addEventListener('keydown', (e) => e.stopPropagation());
  $('ghCode').addEventListener('input', (e) => { if (e.target.value.length < 40 || e.target.value === ghost.code()) return; const r = ghost.load(e.target.value); if (!r) { ghostInfo('That code is not complete. Copy all of it, starting with OVERCUT.'); return; } settings.ghostSrc = ghost.src = 'friend'; $('ghBox').hidden = true; save(); for (const m of marks) m(); ghostInfo(`Loaded a ${fmtTime(r.t)} at ${CIRCUITS[r.track].name}${r.wet ? ' in the wet' : ''}.`); });
  $('ersCell').addEventListener('click', () => setMode((race.player.mode + 1) % 3)); $('drsBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); state.wantDrs = true; });
  $('pracBtn').addEventListener('click', () => { audio.start(); startPractice(); });
  $('hlBtn').addEventListener('click', () => startHighlights()); $('chList').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; settings.chal = +b.dataset.c; save(); setupRace(); syncMenu(); });
  bindPhoto(); bindDaily(); bindSaveCode(); $('carIco').addEventListener('click', () => hud.status()); $('rwBtn').addEventListener('click', () => openRewind()); $('rwGo').addEventListener('click', () => closeRewind(true)); $('rwCancel').addEventListener('click', () => closeRewind(false)); $('rwBar').addEventListener('input', (e) => { if (state.rw) state.rw.t = +e.target.value; });
  const teams = $('teams');
  TEAMS.forEach((t, i) => { const b = document.createElement('button'); b.dataset.v = i; b.style.background = `linear-gradient(135deg, ${t.c1} 0 58%, ${t.c3} 58% 100%)`; b.setAttribute('aria-label', t.name); teams.appendChild(b); });
  const pickTeam = (v) => { settings.team = v | 0; $('teamName').textContent = TEAMS[settings.team].name; save(); setupRace(); };
  marks.push(seg(teams, () => settings.team, pickTeam)); $('teamName').textContent = TEAMS[settings.team].name;
  for (const el of document.querySelectorAll('.seg[data-key]')) {
    const key = el.dataset.key;
    marks.push(seg(el, () => settings[key], (v) => {
      settings[key] = /^\d+$/.test(v) ? +v : v; save();
      if (key === 'quality' || key === 'res' || key === 'perf') setQuality(settings.quality);
      else if (key === 'sound') { audio.on = voice.on = v === 'on'; audio.setVolume(0.8); }
      else if (key === 'nextTyre') { race.player.nextCompound = v; const q = race.player; if (state.mode === 'race' && !race.solo && race.state === 'race' && !q.autoPit && !q.inPit) { q.pitRequest = true; hud.message('Pitting at the end of this lap for ' + ({ inter: 'intermediate' }[v] || v) + ' tyres', 4000); } else if (state.mode === 'race' && !race.solo) hud.message('Next stop: ' + ({ inter: 'intermediate' }[v] || v) + ' tyres', 3000); }
      else if (key === 'weather') { const wetNow = v === 'Rain' || v === 'Storm'; if (wetNow === isSlick(settings.tyre)) settings.tyre = wetNow ? 'inter' : 'medium'; for (const m of marks) m(); setupRace(); }
      else if (key === 'talk') engineer.talk = settings.talk; else if (key === 'voice') { voice.mode = v; if (v !== 'off') { voice.prime(); voice.say('Radio check. Loud and clear.'); } }
      else if (key === 'braking') race.brakeHelp = BRAKING[v];
      else if (key === 'drsMode') race.drsAuto = v !== 'Manual';
      else if (key === 'ersMode') setMode(+v);
      else if (key === 'stewards') { if (state.mode === 'menu') setupRace(); } else if (key === 'heli' || key === 'tags') { /* read every frame */ }
      else if (key === 'ghostSrc') { ghost.src = v; ghostInfo(); }
      else if (key === 'tilt') { document.body.classList.toggle('tilt', false); if (v === 'off') { input.tilt.on = false; $('tiltInfo').textContent = ''; } else { $('tiltInfo').textContent = 'Hold the phone how you like to drive, then allow motion access.'; input.tiltOn().then((ok) => { settings.tilt = ok ? 'on' : 'off'; $('tiltInfo').textContent = ok ? 'Tilt is on. How you are holding the phone now is straight ahead.' : 'Tilt is not available here. The Claude app does not share the motion sensor, so open the game in Safari or Chrome to use it.'; document.body.classList.toggle('tilt', ok); for (const m of marks) m(); }); } }
      else if (key === 'crLaps') { if (state.mode === 'menu') { setupRace(); showMenu(); } }
      else if (key === 'units') hud.units = v; else if (key === 'fps') document.body.classList.toggle('nofps', v === 'off');
      else if (key.startsWith('liv')) { paint(); syncMenu(); }
      else if (state.mode === 'menu') { setupRace(); syncMenu(); }
      for (const m of marks) m(); save();
    }));
  }
  for (const id of ['presets', 'presets2']) {
    const el = $(id);
    for (const [name, t] of Object.entries(PRESETS)) { const b = document.createElement('button'); b.dataset.v = t; b.textContent = name === 'Golden hour' ? 'Golden' : name; el.appendChild(b); }
    marks.push(seg(el, () => { let best = null; for (const t of Object.values(PRESETS)) if (Math.abs(t - settings.time) < 0.03) best = t; return best; }, (v) => setTime(+v)));
  }
  for (const id of ['timeSlider', 'timeSlider2']) $(id).addEventListener('input', (e) => setTime(+e.target.value, id));
  setTime(settings.time);
  marks.push(seg($('camSeg'), () => state.camMode, (v) => { state.camMode = v | 0; settings.cam = state.camMode; save(); }));
  marks.push(seg($('secs'), () => settings.sec, (v) => { settings.sec = v; if (settings.tab === 'challenge') setupRace(); syncMenu(); save(); }));
  setupInfo();
  for (const k of ['c1', 'c2', 'c3']) { const e = $('l' + k); e.value = settings.liv[k]; e.addEventListener('input', () => { settings.liv[k] = e.value; paint(); save(); }); }
  $('livName').value = settings.liv.name; $('livName').addEventListener('input', (e) => { settings.liv.name = e.target.value.toUpperCase().slice(0, 10); paint(); save(); });
  $('livNo').value = settings.liv.no; $('livNo').addEventListener('input', (e) => { settings.liv.no = clamp(Math.round(+e.target.value) || 1, 1, 99); paint(); save(); });
  for (const id of ['livName', 'livNo']) $(id).addEventListener('keydown', (e) => e.stopPropagation());
  $('skip').addEventListener('click', () => skipScene());
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => { settings.tab = b.dataset.tab; settings.sec = ''; state.kind = 'race'; setupRace(); showMenu(); save(); });
  let armed = 0;
  $('crReset').addEventListener('click', () => {
    if (Date.now() - armed > 3500) { armed = Date.now(); $('crReset').textContent = 'Tap again to erase your whole career'; return; }
    armed = 0; settings.career = Career.newCareer(settings.team | 0); setupRace(); showMenu(); save();
  });
  $('pitBtn').addEventListener('click', () => togglePit());
  $('replayBtn').addEventListener('click', () => startReplay());
  $('repExit').addEventListener('click', () => endReplay());
  $('repPlay').addEventListener('click', () => { if (!state.repPlay && state.repT >= replay.length - 0.4) { state.repT = 0; state.dirK = null; snapCamera(); } state.repPlay = !state.repPlay; repSync(); });
  $('repSlow').addEventListener('click', () => { const l = [1, 0.5, 0.25, 0.1]; state.repRate = l[(l.indexOf(state.repRate) + 1) % l.length] || 1; repSync(); cutHere(); });
  marks.push(seg($('repCams'), () => state.camMode, (v) => { state.camMode = +v; state.tvSpot = -1; state.dirK = null; snapCamera(); cutHere(); }));
  for (const [id, k] of [['repPrev', -1], ['repNext', 1]]) $(id).addEventListener('click', () => { const l = race.order.filter((c) => !c.removed), f = state.focus || race.player; state.focus = l[(l.indexOf(f) + k + l.length) % l.length] || race.player; state.tvSpot = -1; state.dirK = null; snapCamera(); repSync(); cutHere(); });
  $('repRec').addEventListener('click', () => { state.dirOn = !state.dirOn; if (state.dirOn) cutHere(true); else { state.repT = 0; state.repPlay = true; state.dirK = null; snapCamera(); } repSync(); });
  $('repClr').addEventListener('click', () => { state.cuts = []; state.dirOn = false; state.dirK = null; repSync(); });
  $('repHide').addEventListener('click', (e) => { e.stopPropagation(); $('rep').classList.add('off'); }); $('c').addEventListener('pointerdown', () => $('rep').classList.remove('off'));
  $('repBar').addEventListener('input', (e) => { state.repT = +e.target.value * replay.length; state.dirK = null; debris.clear(); snapCamera(); });
  $('startBtn').addEventListener('click', () => { audio.start(); go(); });
  $('pauseBtn').addEventListener('click', () => togglePause());
  $('camBtn2').addEventListener('click', () => nextCam());
  $('resumeBtn').addEventListener('click', () => togglePause(false));
  $('restartBtn').addEventListener('click', () => { togglePause(false); setupRace(); startRace(); });
  $('quitBtn').addEventListener('click', () => { togglePause(false); state.kind = 'race'; gridOrder = null; setupRace(); showMenu(); });
  $('againBtn').addEventListener('click', () => { if (state.kind === 'quali') { state.kind = sprintNow() ? 'sprint' : 'race'; setupRace(); startRace(); return; } if (state.kind === 'sprint') { state.kind = 'race'; gridOrder = null; setupRace(); startRace(); return; } if (state.kind === 'practice') { state.kind = 'race'; setupRace(); showMenu(); return; } const next = () => { state.kind = 'race'; gridOrder = null; setupRace(); if (inCareer()) showMenu(); else go(); }; if (inCareer() && state.iv) openInterview(next); else next(); });
  $('menuBtn').addEventListener('click', () => { state.kind = 'race'; gridOrder = null; setupRace(); showMenu(); });
  $('resetBtn').addEventListener('click', () => resetPlayer());
  input.bindTouch({ steer: $('steer'), knob: $('knob'), gas: $('gas'), brake: $('brk'), boost: $('boostBtn') });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'race' && !state.paused) togglePause(true); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
}

function togglePit() {
  if (chal() && chal().noPit) { hud.message('No stops in this challenge', 2000, 'red'); return; }
  const p = race.player; if (race.state !== 'race' || p.autoPit) return;
  p.pitRequest = !p.pitRequest; hud.message(p.pitRequest ? 'Pit this lap: ' + (p.nextCompound || p.compound) + ' tyres' : 'Pit stop cancelled', 2000);
}
// ---- replay director: pick cameras, cars and speeds as it plays, then watch your own cut
function repSync() {
  const f = state.focus || race.player, n = (state.cuts || []).length; $('repCar').textContent = f.isPlayer ? 'You' : f.name.split(' ').pop(); $('repSlow').textContent = state.repRate === 1 ? '1x' : state.repRate + 'x'; $('repPlay').textContent = state.repPlay ? 'Pause' : 'Play';
  $('repRec').textContent = state.dirOn ? 'Finish my cut' : n ? 'Add shots' : 'Direct it'; $('repRec').classList.toggle('pri', !!state.dirOn); $('repClr').hidden = !n; $('repTicks').innerHTML = (state.cuts || []).map((c) => `<i style="left:${(c.t / Math.max(0.1, replay.length) * 100).toFixed(1)}%"></i>`).join('');
  $('repTip').textContent = state.dirOn ? `Recording. Every camera, car or speed you tap becomes a cut. ${n} so far.` : n ? `Your cut, ${n} shot${n > 1 ? 's' : ''}` : ''; for (const m of marks) m();
}
function cutHere(first) { if (state.mode !== 'replay' || !state.dirOn) return; const c = { t: first && !(state.cuts || []).length ? 0 : state.repT, cam: state.camMode, id: (state.focus || race.player).id, rate: state.repRate }; state.cuts = (state.cuts || []).filter((q) => Math.abs(q.t - c.t) > 0.35); state.cuts.push(c); state.cuts.sort((a, b) => a.t - b.t); repSync(); }
function direct() { const l = state.cuts; if (!l || !l.length || state.dirOn || state.hlp) return; let k = -1; for (let i = 0; i < l.length; i++) if (l[i].t <= state.repT + 0.001) k = i; if (k < 0 || k === state.dirK) return; state.dirK = k; const c = l[k]; state.camMode = c.cam; state.repRate = c.rate; state.focus = race.cars.find((q) => q.id === c.id) || null; state.tvSpot = -1; snapCamera(); repSync(); }
function startReplay(hl) {
  if (replay.length < 2) return; if (hl !== true) { state.hlp = null; state.focus = null; $('repTag').textContent = 'Replay'; }
  $('repBar').hidden = hl === true; if (state.mode !== 'done') return;
  state.mode = 'replay'; state.clkEnd = race.clock; state.repT = 0; state.repPlay = true; state.repRate = 1; state.repCam = state.camMode; state.camMode = 3; state.tvSpot = -1;
  state.cuts = []; state.dirOn = false; state.dirK = null; $('rep').classList.remove('off'); $('rep').classList.toggle('hl', hl === true); debris.clear(); repSync();
  $('results').hidden = true; $('hud').hidden = true; $('rep').hidden = false; fx.clear(); audio.setVolume(0); snapCamera();
}
function endReplay() { state.hlp = null; state.focus = null; lower(''); debris.clear(); state.mode = 'done'; if (state.clkEnd) { race.clock = state.clkEnd; if (Math.abs(race.clock - sky.time) > 0.02) sky.drift(race.clock); } state.camMode = state.repCam; settings.cam = state.camMode; $('rep').hidden = true; $('results').hidden = false; }
function syncMenu() {
  const cr = inCareer(), ch = !!chal(), trial = settings.tab === 'trial'; if (ch) drawChallenges(); let first = null, ok = false;
  for (const b of $('secs').children) { const f = b.dataset.for; b.hidden = f === 'c' && !cr || f === 'q' && (cr || ch) || f === 'h' && !ch; if (!b.hidden) { first = first || b.dataset.v; if (b.dataset.v === settings.sec) ok = true; } } if (!ok) settings.sec = first;
  for (const e of document.querySelectorAll('#menu [data-sec]')) e.hidden = e.dataset.sec !== settings.sec;
  for (const e of document.querySelectorAll('.trialonly')) e.hidden = !trial;
  $('trackInfo').textContent = `${CIRCUITS[settings.track].about}, ${settings.units === 'mph' ? (track.length / 1609).toFixed(2) + ' miles' : (track.length / 1000).toFixed(2) + ' km'}, ${track.drs.length} DRS zone${track.drs.length > 1 ? 's' : ''}`;
  if (settings.sec === 'records') renderRecords(settings.rec, $); if (trial) ghostInfo(); setupInfo();
  if (cr && settings.career) { const did = settings.career.practiced === `${settings.career.season}.${settings.career.round}`; $('pracBtn').disabled = did; $('pracInfo').textContent = did ? 'Practice done for this race.' : 'Clean laps earn 40 credits each, and beating the target time earns 120 more.'; }
  for (const e of document.querySelectorAll('.notrial')) e.hidden = trial;
  $('gridRow').hidden = settings.quali === 'on'; $('livEdit').hidden = settings.livOn !== 'on'; $('teamName').textContent = TEAMS[settings.team].name; $('rep').hidden = true;
  $('startBtn').textContent = ch ? chal().daily ? 'Set a time' : 'Start challenge' : trial ? 'Start time trial' : settings.quali === 'on' && !sprintDone() ? 'Start qualifying' : sprintNow() ? 'Start sprint' : sprintDone() ? 'Start Grand Prix' : 'Start race'; if (ch && chal().daily) drawDaily();
  for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('sel', b.dataset.tab === settings.tab);
  for (const m of marks) m();
}
// ---- practice: three laps alone, paid for clean running and for beating the target
function startPractice() { gridOrder = null; state.kind = 'practice'; setupRace(); state.target = refLap() * 1.035; state.prac = { clean: 0, best: 0 }; startRace(); hud.message('Target lap  ' + fmtTime(state.target), 4500); }
function endPractice() {
  const c = settings.career, q = state.prac, hit = q.best && q.best <= state.target, cash = q.clean * 40 + (hit ? 120 : 0); if (c) { c.practiced = `${c.season}.${c.round}`; c.cash += cash; save(); }
  state.mode = 'done'; audio.setVolume(0); $('resTitle').textContent = 'Practice complete'; $('resTable').innerHTML = ''; $('resPrize').innerHTML = `<div>${q.clean} clean lap${q.clean === 1 ? '' : 's'}, best ${fmtTime(q.best)}, target ${fmtTime(state.target)}</div><div>+${cash} credits${hit ? ', target beaten' : ''}</div>`;
  $('againBtn').textContent = 'Back to the garage'; $('replayBtn').hidden = $('hlBtn').hidden = true; $('results').hidden = false;
}

// ---- highlights: moments noted during the race, played back like a TV package
function moment(text, sub, car, kind = 'pass') { const f = replay.frame, l = state.hl[state.hl.length - 1]; if (l && f - l.f < 48 && l.kind === kind) return; state.hl.push({ f, text, sub, id: car.id, kind }); }
function startHighlights(max = 9) {
  const list = state.hl.map((h) => ({ ...h, t: replay.timeOf(h.f) })).filter((h) => h.t > 0.5); if (!list.length) return;
  const rank = { crash: 3, finish: 4, start: 2, pass: 1 }; if (list.length > max) { const keep = new Set(list.slice().sort((a, b) => rank[b.kind] - rank[a.kind] || Math.random() - 0.5).slice(0, max)); state.hlp = { list: list.filter((x) => keep.has(x)), k: -1 }; } else state.hlp = { list, k: -1 };
  startReplay(true); $('repTag').textContent = 'Highlights'; nextClip();
}
function nextClip() {
  const h = state.hlp; h.k++; const c = h.list[h.k]; if (!c) { endReplay(); return; }
  state.repT = Math.max(0, c.t - 3.4); state.focus = race.cars.find((q) => q.id === c.id) || null; state.camMode = c.kind === 'pass' && h.k % 3 === 1 ? 0 : 3; state.tvSpot = -1; lower(c.text, c.sub); fx.clear(); debris.clear(); snapCamera();
}

// menu button: qualifying first if it is switched on, then the race
const sprintNow = () => inCareer() && settings.career && Career.sprintDue(settings.career), sprintDone = () => inCareer() && settings.career && !!Career.sprintGrid(settings.career);
function go() { gridOrder = null; state.kind = settings.tab !== 'trial' && !chal() && settings.quali === 'on' && !sprintDone() ? 'quali' : sprintNow() ? 'sprint' : 'race'; setupRace(); startRace(); }

// rivals' qualifying laps: one real simulated lap gives the reference time, each driver's pace sets the rest
function refLap(pace = 0.97, sharp = 0) {
  const c = newCar(99), d = makeDriver(pace, 3), inp = {}; d.sharp = sharp; c.x = -300; c.u = 62; c.gear = 5; c.psi = Math.PI / 2; c.lap = -1; c.half = true; c.compound = track.wet > 0.3 ? 'inter' : 'soft'; track.locate(c.x, c.z, -1, c._l = {}); c.idx = c._l.i; c.d = c._l.d;
  let t = 0, t0 = 0; while (t < 200) { aiControl(c, d, track, [c], 1 / 120, inp, 99); stepCar(c, inp, 1 / 120, track); t += 1 / 120; if (c.crossed) { c.crossed = false; if (c.lap === 0) t0 = t; else break; } }
  return t - t0;
}
function qualiTable(mine) {
  const diff = DIFFICULTY[settings.diff] || DIFFICULTY.Pro, ref = refLap(0.985 * diff.ai, diff.sharp), cr = inCareer() ? settings.career : null, k = cr ? Career.rivalBoost(cr) : 0;
  const all = (cr ? cr.roster.map((x) => ({ name: x.name, team: x.team, pace: x.pace })) : DRIVERS.map((x) => ({ name: x[0], team: x[1], pace: x[2] })).filter((x, i, a) => i !== a.findIndex((y) => y.team === (settings.team | 0)))).map((x) => ({ ...x, t: ref * 1.013 * Math.pow(0.985 / (x.pace * TEAMS[x.team].pace * (1 + k)), 0.85) * (1 + Math.random() * 0.008) }));
  all.sort((a, b) => a.t - b.t); all.length = Math.min(all.length, (cr ? 20 : settings.cars | 0) - 1);
  all.push({ name: 'YOU', team: cr ? cr.team : settings.team | 0, t: mine || 999 }); return all.sort((a, b) => a.t - b.t);
}
function showQuali() {
  const p = race.player, tb = qualiTable(p.retired ? 0 : p.lastLap); state.mode = 'done'; audio.setVolume(0); gridOrder = tb.map((x) => x.name);
  const pos = gridOrder.indexOf('YOU') + 1; if (pos === 1) settings.rec.poles++; const nw = check(settings.rec, {}); save(); $('hlBtn').hidden = true; $('resTitle').textContent = pos === 1 ? 'Qualifying: pole position' : `Qualifying: you start ${pos}${['th', 'st', 'nd', 'rd'][pos < 4 ? pos : 0]}`; $('resPrize').textContent = nw.length ? 'Trophy earned: ' + nw.join(', ') : '';
  $('resTable').innerHTML = tb.map((x, i) => `<tr class="${x.name === 'YOU' ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${TEAMS[x.team].c1}"></i>${x.name === 'YOU' ? 'You' : x.name}</td><td>${TEAMS[x.team].short}</td><td>${x.t > 900 ? 'No time' : i ? '+' + (x.t - tb[0].t).toFixed(3) : fmtTime(x.t)}</td></tr>`).join('');
  $('againBtn').textContent = sprintNow() ? 'Go to the sprint' : 'Go to the grid'; $('replayBtn').hidden = true; $('results').hidden = false;
}

// ---- TV scenes: grid intro and podium
const introLen = 8.5;
function lower(a, b) { $('lowT').textContent = a; $('lowS').textContent = b; $('lower').classList.toggle('show', !!a); }
function skipScene() { if (state.intro > 0) { state.intro = 0; endIntro(); } else if (state.mode === 'podium') endPodium(); }
function startIntro() {
  state.intro = introLen; $('hud').hidden = true; $('skip').hidden = false; const cr = inCareer() ? round() : null, w = { Changeable: 'Changeable weather', Storm: 'Thunderstorm' }[race.weather] || race.weather;
  lower(chal() ? chal().t : cr ? (session() === 'sprint' ? 'Sprint: ' : '') + cr.gp : track.name + ' Grand Prix', `${race.laps} laps, ${w.toLowerCase()}`);
}
function endIntro() { $('hud').hidden = false; $('skip').hidden = true; lower(''); snapCamera(); }
function startPodium() {
  const top = race.order.filter((c) => c.finished).slice(0, 3); if (top.length < 3) return showResults(true);
  state.mode = 'podium'; state.podT = 11; trackside.celebrate(10); state.podTop = top; $('hud').hidden = true; $('skip').hidden = false; audio.setVolume(0.5);
  podium.show(top, myLivery(), state.gp || track.name + ' Grand Prix'); lower(top[0].isPlayer ? 'You win' : top[0].name, 'Race winner, ' + TEAMS[top[0].team].name);
  top.forEach((c, i) => { c.x = [35.2, 38, 38][i]; c.z = [0, 9, -9][i]; c.psi = [0, -Math.PI / 2 + 0.5, -Math.PI / 2 - 0.5][i]; c.brk = 0; c.crush = [0, 0, 0, 0]; c.u = c.v = c.steer = c.brake = 0; c.slopeF = c.slopeS = 0; c.hop = c.tumble = 0; c.y = 0; }); snapCamera();
}
function endPodium() { podium.hide(); lower(''); $('skip').hidden = true; showResults(true); if (settings.autohl !== 'off' && !race.solo && state.hl.length > 2) startHighlights(3); }

function showMenu() {
  if (pending) { const p = pending; pending = null; Object.assign(settings, p); lastProg = progress(); setupRace(); }
  if (inCareer()) { if (!settings.career) settings.career = Career.newCareer(settings.team | 0); Career.render(settings.career, $, (k) => CIRCUITS[k].name, (key) => { if (Career.buy(settings.career, key)) { save(); setupRace(); showMenu(); } }, settings.crLaps, (i) => { if (i < 0) Career.decline(settings.career); else Career.accept(settings.career, i); save(); setupRace(); showMenu(); }, () => { save(); setupRace(); showMenu(); }); $('crReset').textContent = 'Restart career'; }
  syncMenu();
  for (const m of marks) m();
  state.mode = 'menu'; state.paused = false;
  $('menu').hidden = false; $('hud').hidden = true; $('results').hidden = true; $('pause').hidden = true; document.body.classList.remove('racing');
  audio.setVolume(0); menuFocus = -1;
}
function startRace() {
  state.gp = inCareer() ? round().gp : '';
  state.mode = 'race'; state.paused = false;
  $('menu').hidden = true; $('results').hidden = true; $('hud').hidden = false; document.body.classList.add('racing');
  hud.lights(0, !race.solo); hud._rev = -1;
  audio.on = voice.on = settings.sound !== 'off'; audio.setVolume(0.8);
  snapCamera(); $('skip').hidden = true; if (settings.intro !== 'off' && isRace() && !race.solo) startIntro();
}
function togglePause(v) {
  if (state.mode !== 'race' || state.intro > 0 || state.rw) return;
  state.paused = v === undefined ? !state.paused : v;
  $('pause').hidden = !state.paused;
  audio.setVolume(state.paused ? 0 : 0.8); if (state.paused) { voice.stop(); comms.close(); }
  for (const m of marks) m();
}
const eyeView = () => settings.cockpit === 'Eye';
const CAMS = [0, 4, 1, 2, 3];      // chase, TV pod, cockpit, nose, trackside
function nextCam() { state.camMode = CAMS[(CAMS.indexOf(state.camMode) + 1) % CAMS.length]; settings.cam = state.camMode; save(); for (const m of marks) m(); }
function resetPlayer() {
  const c = race.player, i = c.idx; if (c.retired) return; c.hop = c.vy = c.tumble = c.tumbleV = 0; c.ghostT = 2;
  c.x = track.lx[i]; c.z = track.lz[i]; c.psi = Math.atan2(track.tx[i], track.tz[i]); c.u = 0; c.v = 0; c.r = 0; c.inPit = false; c.offTrack = 0;
}
// ---- sprint result: points, then straight on to the Grand Prix grid
function endSprint() {
  if (race.player.retired && !state.spr) { state.spr = 1; state.mode = 'done'; hud.message('Finishing the sprint without you', 5000); setTimeout(() => { race.finishRest(1500); hud.clear(); endSprint(); }, 120); return; } state.spr = 0; race.finishRest(90);
  const line = Career.scoreSprint(settings.career, race.order); save(); state.mode = 'done'; audio.setVolume(0); hud.clear(); const lead = race.order[0], pos = race.order.indexOf(race.player) + 1;
  $('resTitle').textContent = pos === 1 ? 'You win the sprint' : `Sprint: P${pos}`; $('resPrize').innerHTML = `<div>${line}</div>`; $('resChart').innerHTML = '';
  $('resTable').innerHTML = race.order.map((c, k) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td><i style="background:${TEAMS[c.team].c1}"></i>${c.isPlayer ? 'You' : c.name}</td><td>${TEAMS[c.team].short}</td><td>${c.retired ? 'Retired' : k ? '+' + Math.max(0, c.total - lead.total).toFixed(3) : fmtTime(c.total)}</td></tr>`).join('');
  $('againBtn').textContent = 'Go to the Grand Prix'; $('hlBtn').hidden = !state.hl.length; $('replayBtn').hidden = replay.length < 2; $('results').hidden = false;
}
// ---- track of the day
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function dailyRows() {
  const d = dailyDef(), mine = settings.daily && settings.daily.date === d.date ? settings.daily : {}; if (!d.ref && track.id === d.track) d.ref = refLap(1.02, 1); if (!d.ref) return []; const l = pros(d.date, d.ref);
  for (const r of board.date === d.date ? board.rows : []) if (!r.mine) l.push(r); for (const f of mine.friends || []) l.push({ n: f.n, t: f.t, friend: true }); if (mine.t) l.push({ n: settings.dName || 'You', t: mine.t, me: true }); return l.sort((a, b) => a.t - b.t);
}
function drawDaily(note) {
  const d = dailyDef(), l = dailyRows(), me = l.find((r) => r.me), left = 24 - new Date().getUTCHours(); $('dyName').textContent = CIRCUITS[d.track].name; $('dyInfo').textContent = `${clockTxt(d.time)}, ${d.weather.toLowerCase()}, three laps, same car for everybody. New track in ${left} hour${left === 1 ? '' : 's'}.`;
  $('dyTable').innerHTML = l.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.n)}</td><td>${r.me ? '' : r.pro ? 'Pro' : r.friend ? 'Friend' : 'Driver'}</td><td>${fmtTime(r.t)}</td></tr>`).join('');
  $('dyPost').disabled = !me || !board.db; $('dyCopy').disabled = !me; $('dyNote').textContent = note || (!me ? 'Set a time to get on the board.' : !window.claude ? 'Send your lap code to a friend to compare times.' : !board.db ? 'Sign in to Claude to share your time on the board.' : board.state === 'write' ? 'Your time is on the shared board.' : 'Put your time on the board for everyone who plays.');
}
function endDaily() {
  const d = dailyDef(), p = race.player, t = p.bestLap || 0, was = settings.daily && settings.daily.date === d.date ? settings.daily : { date: d.date, friends: [] }, nw = t && (!was.t || t < was.t); if (nw) { was.t = t; board.state = board.state === 'write' ? 'read' : board.state; } settings.daily = was; save(); state.mode = 'done'; audio.setVolume(0); hud.clear();
  const l = dailyRows(), pos = l.findIndex((r) => r.me) + 1; $('resTitle').textContent = !t ? 'No clean lap' : nw ? `P${pos} today with ${fmtTime(t)}` : `Best today is still ${fmtTime(was.t)}`; $('resPrize').innerHTML = `<div>${t ? `Your best lap this time: ${fmtTime(t)}` : 'Stay inside the white lines for a lap to count.'}</div>`; $('resChart').innerHTML = '';
  $('resTable').innerHTML = l.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.n)}</td><td>${r.pro ? 'Pro' : ''}</td><td>${fmtTime(r.t)}</td></tr>`).join(''); $('againBtn').textContent = 'Try again'; $('hlBtn').hidden = true; $('replayBtn').hidden = replay.length < 2; $('results').hidden = false;
}
function bindDaily() {
  board.onRows = () => { if (settings.sec === 'daily' && state.mode === 'menu') drawDaily(); }; board.start();
  $('dyWho').value = settings.dName || ''; $('dyWho').addEventListener('input', (e) => { settings.dName = e.target.value.slice(0, 12); save(); }); for (const id of ['dyWho', 'dyCode']) $(id).addEventListener('keydown', (e) => e.stopPropagation());
  $('dyPost').addEventListener('click', async () => { const n = (settings.dName || '').trim(); if (!n) { drawDaily('Type a name for the board first.'); $('dyWho').focus(); return; } $('dyPost').disabled = true; const ok = await board.post(n, settings.daily.t, dailyDef().track); drawDaily(ok ? 'Posted. Your time is on the shared board.' : 'Only people invited as contributors can post here. Send your lap code to a friend instead.'); });
  $('dyCopy').addEventListener('click', async () => { const c = ghost.code(); if (!c) { drawDaily('Drive a clean lap first.'); return; } try { await navigator.clipboard.writeText(c); drawDaily('Copied. Your friend pastes it on this page to join your board.'); } catch (e) { $('dyCode').value = c; $('dyCode').select(); drawDaily('Copy the code from the box and send it.'); } });
  $('dyCode').addEventListener('input', (e) => { const v = e.target.value; if (v.length < 40 || v === ghost.code()) return; const r = ghost.load(v), d = dailyDef(); if (!r) { drawDaily('That code is not complete. Copy all of it, starting with OVERCUT.'); return; } if (r.track !== d.track || r.wet !== (d.weather === 'Rain')) { drawDaily(`That lap is from ${CIRCUITS[r.track] ? CIRCUITS[r.track].name : 'another track'}, not today's track.`); return; }
    const m = settings.daily && settings.daily.date === d.date ? settings.daily : { date: d.date, friends: [] }; m.friends = (m.friends || []).filter((f) => Math.abs(f.t - r.t) > 0.001).concat({ n: 'Friend ' + ((m.friends || []).length + 1), t: r.t }).slice(-8); settings.daily = m; save(); e.target.value = ''; drawDaily('Added to your board. Their ghost runs with you now.'); settings.ghostSrc = ghost.src = 'friend'; });
}
// ---- flashback: scrub back through the last seconds, then drive on from there
const canRewind = () => +settings.rewind > 0 && !chal() && ['race', 'sprint', 'practice', 'trial'].includes(session());
function rwButton() { const p = race.player, b = $('rwBtn'), on = state.rwLeft > 0 && state.mode === 'race' && !state.rw && !(state.intro > 0) && rewind.list.length > 3 && !(p.finished && !p.retired), hot = on && p.retired; if (b.hidden === on) b.hidden = !on; b.classList.toggle('hot', hot); const t = (hot ? 'Rewind  ' : '') + (state.rwLeft > 90 ? '' : state.rwLeft); if ($('rwN').textContent !== t) $('rwN').textContent = t; }
function openRewind() {
  if (!(state.rwLeft > 0) || state.mode !== 'race' || state.rw || state.paused || state.intro > 0 || rewind.list.length < 4 || (race.player.finished && !race.player.retired) || state.rwHold > 0) return;
  const max = Math.min(14, race.raceTime - rewind.list[0].at, replay.length - 0.3); if (max < 1) return; comms.close(); voice.stop(); state.rw = { now: rewind.take(race, {}), t: Math.min(5, max), shown: 0, max };
  $('rwBar').max = max; $('rwBar').value = state.rw.t; $('rwd').hidden = false; $('rwBtn').hidden = true; document.body.classList.add('rwon'); hud.cpT = 0; $('carp').className = ''; document.body.classList.remove('carp'); audio.setVolume(0); hud.clear(); audio.beep(520, 0.12, 0.08);
}
function closeRewind(go) {
  const w = state.rw; if (!w) return; const s = go ? rewind.find(w.now.at, w.t) : null; rewind.put(s || w.now, race); state.rw = null; $('rwd').hidden = true; document.body.classList.remove('rwon'); audio.setVolume(0.8); fx.clear(); debris.clear(); if (skids) skids.clear(); snapCamera();
  for (const c of race.cars) visuals[c.id]._brk = c.brk || 0; if (!s) return; rewind.cut(s); if (state.rwLeft < 90) state.rwLeft--; const gone = w.now.at - s.at; replay.n = Math.max(1, replay.n - Math.round(gone * 12)); state.hl = state.hl.filter((h) => h.f <= replay.n); state.finishT = 0; state.rwHold = 1.1; Object.assign(state, { lastPos: s.extra.pos, passes: s.extra.passes, led: s.extra.led });
  const p = race.player; ghost.cur.length = Math.min(ghost.cur.length, Math.max(0, Math.floor((race.raceTime - p.lapStart) * 10)) * 5); if (race.solo) p.lapBad = true; engineer.q = []; hud.message(race.solo ? 'Go. This lap will not count' : 'Go', 1400, 'green');
}
// ---- challenges
function endChallenge() {
  if (chal().daily) return endDaily();
  const h = chal(), p = race.player, o = race.order, b = o[1]; if (!race.solo) race.finishRest(90);
  const x = { pos: o.indexOf(p) + 1, retired: p.retired, damage: p.damage, react: state.react, lap: p.lastBad ? 0 : p.lastLap, ref: state.refLap, gained: p.grid - (o.indexOf(p) + 1), margin: b && b.finished && p.finished ? b.total - p.total : 9 }; x.lapTxt = fmtTime(x.lap); x.refTxt = fmtTime(x.ref);
  const m = medal(h, x), had = (settings.medals = settings.medals || {})[h.id] || 0; if (m > had) settings.medals[h.id] = m; save(); state.mode = 'done'; audio.setVolume(0); hud.clear();
  $('resTitle').textContent = m ? `${MEDAL[m]}: ${h.t}` : `${h.t}: not this time`; $('resPrize').innerHTML = `<div>${x.retired ? 'You did not finish' : h.show ? h.show(x) : 'You finished P' + x.pos}</div><div class="mdl">${h.goals.map((g, i) => `<span class="${3 - i <= m ? 'got' : ''}"><i class="m${3 - i}"></i>${g}</span>`).join('')}</div>${m > had ? '<div>New best medal</div>' : ''}`;
  $('resTable').innerHTML = ''; $('resChart').innerHTML = ''; $('againBtn').textContent = 'Try again'; $('hlBtn').hidden = true; $('replayBtn').hidden = replay.length < 2; $('results').hidden = false;
}
function drawChallenges() { const md = settings.medals || {}; $('chList').innerHTML = CHALLENGES.map((c, i) => `<button class="chb ${i === (settings.chal | 0) ? 'sel' : ''}" data-c="${i}"><i class="m${md[c.id] || 0}"></i><b>${c.t}</b><small>${c.d}</small></button>`).join(''); const c = CHALLENGES[settings.chal | 0]; $('chGoal').innerHTML = c.goals.map((g, i) => `<span class="${(md[c.id] || 0) >= 3 - i ? 'got' : ''}"><i class="m${3 - i}"></i>${g}</span>`).join(''); const n = Object.values(md).reduce((a, b) => a + (b === 3 ? 1 : 0), 0); $('chCount').textContent = `${n} of ${CHALLENGES.length} gold`; }
// ---- race report: everyone's position lap by lap, and the driver of the day
function report() {
  const N = race.cars.length, laps = race.laps, W = 540, H = 128, X = (l) => 26 + l / Math.max(1, laps) * (W - 92), Y = (q) => 8 + (q - 1) / Math.max(1, N - 1) * (H - 16), top = race.order.slice(0, 3);
  let ly = -9; const lab = new Map(); race.order.forEach((c, i) => { if (c.finished && (c.isPlayer || i < 3)) { ly = Math.max(Y(i + 1) + 4, ly + 13); lab.set(c, ly); } });
  const lines = race.order.slice().reverse().map((c) => { const h = race.chart[c.name] || [], pts = [[X(0), Y(c.grid)]]; for (let l = 1; l < h.length; l++) if (h[l]) pts.push([X(Math.min(l, laps)), Y(h[l])]); if (c.finished) pts[Math.max(0, pts.length - 1)] = [X(laps), Y(race.order.indexOf(c) + 1)]; const me = c.isPlayer, big = me || top.includes(c), col = me ? '#ffffff' : TEAMS[c.team].c1; return `<polyline points="${pts.map((q) => q.map((v) => v.toFixed(1)).join()).join(' ')}" fill="none" stroke="${col}" stroke-width="${me ? 3 : big ? 2 : 1.3}" stroke-linejoin="round" opacity="${me ? 1 : big ? 0.95 : 0.42}"/>${big && c.finished ? `<text x="${W - 60}" y="${lab.get(c)}" fill="#fff" font-size="11.5" font-weight="${me ? 800 : 600}">${race.order.indexOf(c) + 1} ${me ? 'You' : c.name.split(' ').pop().slice(0, 8)}</text>` : ''}`; }).join('');
  $('resChart').innerHTML = `<svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="Positions lap by lap">${Array.from({ length: laps + 1 }, (_, l) => (laps <= 12 || l % 5 === 0 ? `<path d="M${X(l)} 4V${H - 4}" stroke="rgba(190,230,225,.12)"/><text x="${X(l)}" y="${H + 10}" fill="#8fa5a3" font-size="10.5" text-anchor="middle">${l || 'Grid'}</text>` : '')).join('')}${lines}</svg>`;
  let best = null; race.order.forEach((c, i) => { if (c.retired || !c.finished) return; const s = (c.grid - i - 1) * 1.1 + (i === 0 ? 6 : i < 3 ? 3 : 0) + (race.fastest && race.fastest.name === c.name ? 3 : 0) - (c.pen ? 3 : 0) + (c.isPlayer ? 0.5 : 0); if (!best || s > best.s) best = { s, c, i }; }); if (!best) return '';
  const up = best.c.grid - best.i - 1; return `Driver of the day: ${best.c.isPlayer ? 'you' : best.c.name}${up > 2 ? `, up ${up} places` : best.i === 0 ? ', a win' : race.fastest && race.fastest.name === best.c.name ? ', fastest lap' : ''}`;
}
// ---- media pen
function openInterview(next) {
  const iv = state.iv; state.iv = null; if (!iv) return next(); $('results').hidden = true; $('ivWho').textContent = iv.who; $('ivQ').textContent = iv.q; $('ivOut').textContent = ''; $('ivNext').hidden = true;
  $('ivA').innerHTML = iv.a.map((a, i) => `<button class="act" data-a="${i}">${a.t}</button>`).join(''); $('interview').hidden = false;
  for (const b of $('ivA').children) b.onclick = () => { const a = iv.a[+b.dataset.a]; a.f(); save(); for (const q of $('ivA').children) { q.disabled = true; q.classList.toggle('focus', q === b); } $('ivOut').textContent = a.out; $('ivNext').hidden = false; };
  $('ivNext').onclick = () => { $('interview').hidden = true; next(); };
}
// count the result the moment the race is decided, before the podium or replays, so nothing that happens later can lose it
function tally(dotd) {
  if (state.tally) return state.tally.lines + `<div>${state.tally.tail}${dotd ? `. ${dotd}` : ''}</div>` + state.tally.extra;
  const me = race.player, x = { pos: race.order.indexOf(me) + 1, grid: me.grid, retired: me.retired, pen: me.pen, warn: me.warn, damage: me.damage, fast: !!race.fastest && race.fastest.name === me.name, led: state.led, overtakes: state.passes, wet: race.weather !== 'Dry' && track.wet > 0.3, night: sky.night > 0.6, diff: settings.diff, track: track.id }; x.points = x.pos <= 10 && !x.retired;
  let extra = '', lines = '';
  if (inCareer()) {
    const t0 = settings.career.titles; lines = Career.score(settings.career, race.order, race.playerHits, x).map((q) => `<div>${q}</div>`).join(''); settings.rec.titles += settings.career.titles - t0;
    const hs = Object.entries(race.playerHits).sort((p, q) => q[1] - p[1])[0]; state.iv = Career.interview(settings.career, { pos: x.pos, retired: x.retired, hits: hs ? hs[1] : 0, hitFull: hs ? hs[0] : '', hitName: hs ? hs[0].split(' ').pop() : '' });
  }
  const nw = addRace(settings.rec, x); if (nw.length) extra = `<div>Trophy earned: ${nw.join(', ')}</div>`;
  state.tally = { lines, extra, tail: `${state.passes} overtake${state.passes === 1 ? '' : 's'}${me.pen ? `, ${me.pen} seconds of penalties` : ''}` }; save(); return '';
}
function showResults(seen) {
  if (chal()) return endChallenge();
  if (session() === 'quali') return showQuali();
  if (session() === 'practice') return endPractice();
  if (session() === 'sprint') return endSprint();
  if (!seen && race.player.retired) {            // play the rest of the race out behind a short notice
    state.mode = 'done'; hud.message('Finishing the race without you', 9000); setTimeout(() => { race.finishRest(1500); hud.clear(); tally(); startPodium(); }, 120); return;
  }
  if (!seen) { race.finishRest(90); tally(); return startPodium(); }
  $('replayBtn').hidden = false; $('hlBtn').hidden = !state.hl.length; $('hud').hidden = false; state.mode = 'done'; audio.setVolume(0);
  $('resPrize').textContent = ''; const dotd = report();
  if (!state.tally) tally(); $('resPrize').innerHTML = tally(dotd);
  $('againBtn').textContent = inCareer() ? 'Next race' : 'Race again';
  const p = race.player, rows = [];
  const lead = race.order[0];
  race.order.forEach((c, k) => {
    const gap = c.retired ? 'Retired' : c.finished ? (k === 0 ? fmtTime(c.total) : '+' + (c.total - lead.total).toFixed(3)) : (c.lap < lead.lap - 1 + (lead.finished ? 0 : 1) ? `+${Math.max(1, race.laps - Math.max(0, c.lap))} lap` : 'running');
    rows.push(`<tr class="${c === p ? 'me' : ''}"><td>${k + 1}</td><td><i style="background:${TEAMS[c.team].c1}"></i>${c.name === 'YOU' ? 'You' : c.name}${c.pen ? ` <s>+${c.pen}s</s>` : ''}</td><td>${TEAMS[c.team].short}</td><td>${gap}</td><td>${fmtTime(c.bestLap)}</td></tr>`);
  });
  $('resTable').innerHTML = rows.join('');
  $('resTitle').textContent = p.pos === 1 ? 'You win' : p.retired ? 'Retired' : `You finished ${p.pos}${['th', 'st', 'nd', 'rd'][p.pos < 4 ? p.pos : 0]}`;
  $('results').hidden = false;
}

// results and interview screens with a controller: move with the D-pad, A to choose
function modalNav(ev) {
  const box = [$('interview'), $('results')].find((m) => !m.hidden); if (!box) return; const items = Array.from(box.querySelectorAll('button')).filter((b) => b.offsetParent && !b.disabled); if (!items.length) return;
  let k = items.findIndex((b) => b.classList.contains('focus')); if (ev === 'accept') { (items[k] || box.querySelector('.pri') || items[0]).click(); return; } for (const b of items) b.classList.remove('focus'); k = k < 0 ? 0 : (k + (ev === 'up' || ev === 'left' ? items.length - 1 : 1)) % items.length; items[k].classList.add('focus'); items[k].scrollIntoView({ block: 'nearest' });
}
// simple controller / keyboard navigation of the main menu
let menuFocus = -1;
function menuNav(ev) {
  const items = Array.from($('menu').querySelectorAll('.seg, .go, .act')).filter((e) => e.offsetParent);
  if (menuFocus < 0) menuFocus = items.length - 1;
  const cur = items[menuFocus];
  const clear = () => document.querySelectorAll('.focus').forEach((e) => e.classList.remove('focus'));
  if (ev === 'up') menuFocus = (menuFocus + items.length - 1) % items.length;
  else if (ev === 'down') menuFocus = (menuFocus + 1) % items.length;
  else if ((ev === 'left' || ev === 'right') && cur.classList.contains('seg')) {
    const bs = Array.from(cur.children); let k = bs.findIndex((b) => b.classList.contains('sel'));
    k = clamp(k + (ev === 'right' ? 1 : -1), 0, bs.length - 1); bs[k].click();
  } else if (ev === 'accept') { if (!cur.classList.contains('seg')) cur.click(); }
  clear(); const n = items[menuFocus];
  if (!n.classList.contains('seg')) n.classList.add('focus'); else (n.querySelector('.sel') || n.children[0]).classList.add('focus');
  n.scrollIntoView({ block: 'nearest' });
}

// ------------------------------------------------------------------ photo mode
function bindPhoto() {
  $('photoBtn').addEventListener('click', () => openPhoto()); $('repPhoto').addEventListener('click', () => openPhoto()); $('phExit').addEventListener('click', () => closePhoto()); $('shotClose').addEventListener('click', () => { $('shot').hidden = true; });
  for (const [id, k] of [['phFov', 'fov'], ['phDof', 'dof'], ['phExp', 'exp'], ['phRoll', 'roll']]) $(id).addEventListener('input', (e) => { if (state.photo) state.photo[k] = +e.target.value; });
  marks.push(seg($('phFilt'), () => (state.photo ? state.photo.filt : 0), (v) => { if (state.photo) state.photo.filt = +v; }));
  $('phCar').addEventListener('click', () => { const h = state.photo; if (!h) return; const l = race.cars.filter((c) => !c.removed); h.car = l[(l.indexOf(h.car) + 1) % l.length]; h.off.set(0, 0, 0); });
  $('phSave').addEventListener('click', () => takePhoto());
  const pts = new Map(), pad = $('photo'); let d0 = 0, m0 = null;
  pad.addEventListener('pointerdown', (e) => { if (e.target.closest('.barr')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); try { pad.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } d0 = 0; $('phHint').hidden = true; });
  pad.addEventListener('pointermove', (e) => {
    const h = state.photo, q = pts.get(e.pointerId); if (!h || !q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { h.yaw -= dx * 0.006; h.pitch = clamp(h.pitch + dy * 0.004, -0.08, 1.45); }
    else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (d0) { h.dist = clamp(h.dist * d0 / d, 1.6, 90); slide(h, m[0] - m0[0], m[1] - m0[1]); } d0 = d; m0 = m; }
  });
  const up2 = (e) => { pts.delete(e.pointerId); d0 = 0; }; pad.addEventListener('pointerup', up2); pad.addEventListener('pointercancel', up2);
  pad.addEventListener('wheel', (e) => { if (state.photo) state.photo.dist = clamp(state.photo.dist * (1 + e.deltaY * 0.001), 1.6, 90); }, { passive: true });
}
function slide(h, dx, dy) { const k = h.dist * 0.0016; h.off.x -= Math.cos(h.yaw) * -dx * k; h.off.z += Math.sin(h.yaw) * -dx * k; h.off.y = clamp(h.off.y + dy * k, -0.5, 25); }
function openPhoto() {
  if (state.photo) return; const from = state.mode; if (from === 'race') state.paused = true; else if (from === 'replay') { state.repPlay = false; $('repPlay').textContent = 'Play'; } else return;
  const c = state.focus || race.player; state.photo = { from, car: c, yaw: c.psi + 2.5, pitch: 0.13, dist: 7, fov: 38, dof: 1, exp: 1, roll: 0, filt: 0, off: new THREE.Vector3() };
  $('pause').hidden = $('rep').hidden = $('hud').hidden = true; $('photo').hidden = false; $('phHint').hidden = false; lower(''); for (const [id, k] of [['phFov', 'fov'], ['phDof', 'dof'], ['phExp', 'exp'], ['phRoll', 'roll']]) $(id).value = state.photo[k]; for (const m of marks) m();
}
function closePhoto() {
  const h = state.photo; if (!h) return; state.photo = null; $('photo').hidden = true; renderer.toneMappingExposure = sky.exposure; if (composer) composer.grade.material.uniforms.uFilt.value = 0; canvas.style.filter = '';
  if (h.from === 'race') { $('pause').hidden = false; $('hud').hidden = false; } else $('rep').hidden = false; snapCamera();
}
async function takePhoto() {
  const w = innerWidth, k = Math.min(3, 2560 / w); renderer.setPixelRatio(k); if (composer) composer.setSize(w, innerHeight, k); renderer.setSize(w, innerHeight, false); stepFrame(0); stepFrame(0);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.94)); resize(); if (!blob) return;
  const url = URL.createObjectURL(blob); $('shotImg').src = url; $('shotTxt').textContent = 'Press and hold the picture to save it.'; $('shot').hidden = false;
  try { const d = window.claude && window.claude.use && await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 3000))]); if (d) { await d.save({ filename: `overcut-${track.name.toLowerCase().replace(/ /g, '-')}-${Date.now() % 100000}.jpg`, data: blob }); $('shotTxt').textContent = 'Saved.'; } } catch (e) { /* declined: the picture is still on screen */ }
}

// ------------------------------------------------------------------ cameras
function insideCar(c) { const dx = camera.position.x - c.x, dz = camera.position.z - c.z, s = Math.sin(c.psi), k = Math.cos(c.psi); return Math.abs(dx * k - dz * s) < 1.05 && Math.abs(dx * s + dz * k) < 2.9 && camera.position.y - c.y < 1.25; }
function snapCamera() { state.snap = true; }
const fwd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tvPit = () => { const p = race.player; if (settings.tvpit === 'off' || state.mode !== 'race' || !p.autoPit || !p.inPit || state.camMode === 3 || p.pitDone || (chal() && chal().pit)) return false; const bx = race.pDrv.box === undefined ? boxX(p.team) : race.pDrv.box; return p.x > bx - 70 && p.x < bx + 6 && !(p.pitTimer > 0 && p.pitTimer < 1.35); };
// ---- sitting in the car
let seat = null; const eyeS = { look: 0, gx: 0, gz: 0 }, eyeE = new THREE.Euler(), eyeQ = new THREE.Quaternion();
function eyeCam(p, dt, speed) { const v = visuals[p.id], b = v.lods[0].group.children[0], k = (r) => (state.snap ? 1 : 1 - Math.exp(-dt * r)); v.root.updateMatrixWorld(true); const j = track.W(p.idx + Math.round((9 + speed * 0.36) / track.ds)), l = track.line[j] * 0.6, ang = Math.atan2(track.px[j] + track.nx[j] * l - p.x, track.pz[j] + track.nz[j] * l - p.z) - p.psi, a = Math.atan2(Math.sin(ang), Math.cos(ang)); eyeS.look += (clamp(a * 0.34, -0.26, 0.26) * smooth(3, 14, speed) - eyeS.look) * k(5); eyeS.gx += (clamp(-(p.ay || 0) * 0.00055, -0.022, 0.022) - eyeS.gx) * k(8); eyeS.gz += (clamp(-(p.ax || 0) * 0.0005, -0.014, 0.022) - eyeS.gz) * k(8); camera.position.set(eyeS.gx, 0.845, 0.12 + eyeS.gz).applyMatrix4(b.matrixWorld); b.getWorldQuaternion(camera.quaternion); const back = input.lookBack; eyeE.set(-0.055 + eyeS.gz * 0.7, Math.PI + eyeS.look + input.lookX * 1.1 + (back ? Math.PI : 0), -eyeS.gx * 1.5, 'YXZ'); camera.quaternion.multiply(eyeQ.setFromEuler(eyeE)); return 56 + smooth(40, 92, speed) * 3; }
function sitDown(on, p, dt) { if (!ck) return; const v = visuals[p.id]; if (seat !== v) { seat.bodyMat.userData.livery.uCk.value = 0; seat.drivers[0].root.visible = true; v.lods[0].group.children[0].add(ck.g); ck.car = { b: v.lods[0].group.children[0], g: v.root }; seat = v; } const n = on ? 0.09 : 0.25; if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); } if (ck.g.visible !== on) { ck.g.visible = on; ck.f = 1; v.drivers[0].root.visible = !on; v.bodyMat.userData.livery.uCk.value = on ? (settings.pillar === 'on' ? 1 : 2) : 0; document.body.classList.toggle('eye', on); }
  if (!on) return; const mph = settings.units === 'mph', d = race.solo || state.mode !== 'race' ? null : ghost.delta(race.raceTime - p.lapStart, p.idx); ck.every = tune.tier ? 6 : 3; ck.update({ st: p.steer, rpm: clamp((p.rpm - 3500) / 8900, 0, 1), t: U.uTime.value, gear: p.u < -0.5 ? 'R' : p.u < 0.5 ? 'N' : String(p.gear), mph: Math.max(0, p.u) * (mph ? 2.237 : 3.6), unit: mph ? 'MPH' : 'KM/H', pos: p.pos || 1, lap: `LAP ${clamp((p.lap || 0) + 1, 1, race.laps)}/${race.laps}`, delta: d === undefined ? null : d, time: fmtLap(state.mode === 'race' && p.lap >= 0 ? race.raceTime - p.lapStart : 0), tt: p.tt || [92, 92, 90, 90], bat: p.battery, boost: p.boosting, flag: race.sc || race.red || track.yellow > 0 ? '#ffd400' : null }, dt); if (!(tune.tier > 1)) ck.mirror(renderer, scene, [v.root, sky.clouds]); }
const fmtLap = (t) => `${Math.floor(Math.max(0, t) / 60)}:${(Math.max(0, t) % 60).toFixed(1).padStart(4, '0')}`;
function updateCamera(dt) {
  const p = state.mode === 'replay' && state.focus ? state.focus : race.player; if (state.pitCut && !tvPit()) { state.pitCut = 0; snapCamera(); }
  fwd.set(Math.sin(p.psi), 0, Math.cos(p.psi));
  const speed = Math.abs(p.u);
  let fov = 62;
  if (state.photo) {
    const h = state.photo, c = h.car, tx = c.x + h.off.x, ty = c.y + 0.55 + h.off.y, tz = c.z + h.off.z; h.yaw += input.lookX * dt * 1.6; h.pitch = clamp(h.pitch + (input.lookY || 0) * dt, -0.08, 1.45); h.dist = clamp(h.dist * (1 - (input.zoom || 0) * dt), 1.6, 90);
    camera.position.set(tx + Math.sin(h.yaw) * Math.cos(h.pitch) * h.dist, ty + Math.sin(h.pitch) * h.dist, tz + Math.cos(h.yaw) * Math.cos(h.pitch) * h.dist); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.16);
    camera.up.copy(up); camera.lookAt(tx, ty, tz); camera.rotateZ(h.roll * Math.PI / 180); fov = h.fov; state.snap = true;
  } else if (state.testCam) {
    const t = state.testCam; camera.position.set(p.x + t[0], p.y + t[1], p.z + t[2]); camera.up.copy(up); camera.lookAt(p.x + (t[4] || 0), p.y + (t[5] === undefined ? 0.5 : t[5]), p.z + (t[6] || 0)); fov = t[3] || 40;
  } else if (tvPit()) {                                              // the director cuts to the pit box while your car drives itself in
    const bx = race.pDrv.box === undefined ? boxX(p.team) : race.pDrv.box; if (state.pitCut !== 1) { state.pitCut = 1; state.snap = true; }
    const k = clamp(1 - (bx - p.x) / 70, 0, 1); camera.position.set(bx + 8.2 - k * 1.6, p.y + 1.35 + k * 0.9, 11.4 - k * 1.2); camera.up.copy(up); camera.lookAt(lerp(p.x, bx, 0.3 + 0.7 * k), p.y + 0.6, p.z); fov = lerp(24, 47, k);
  } else if (state.mode === 'podium') {
    const a = Math.sin((11 - state.podT) * 0.16) * 0.5 - 0.1, r = 12.5 - (11 - state.podT) * 0.28; camera.position.set(40 - Math.cos(a) * r, 1.9 + (11 - state.podT) * 0.05, Math.sin(a) * r); camera.up.copy(up); camera.lookAt(40, 1.75, 0); fov = 40;
  } else if (state.intro > 0) {
    const t = introLen - state.intro, side = p.z > 0 ? -1 : 1;
    if (t < 3.2) { const x = -178 + t * 44; camera.position.set(x, 1.1 + t * 0.35, 0.2); camera.up.copy(up); camera.lookAt(x + 14, 1.0, 0); fov = 50; }
    else if (t < 6) { const k = (t - 3.2) / 2.8; camera.position.set(p.x + 4.6 - k * 4.4, 0.75 + k * 0.2, p.z + side * 2.9); camera.up.copy(up); camera.lookAt(p.x + 0.8 - k * 1.6, 0.55, p.z); fov = 44; }
    else { const k = (t - 6) / 2.5; camera.position.set(p.x + 34 - k * 8, 6.5 - k * 2.5, side * 5); camera.up.copy(up); camera.lookAt(p.x - 12, 0.5, 0); fov = 34; }
    const shot = t < 3.2 ? 0 : t < 6 ? 1 : 2; if (shot !== state.shot) { state.shot = shot; state.snap = true; state.tvSpot = -1 - shot; }
  } else if (state.mode === 'menu') {
    state.orbit += dt * 0.16;
    const side = p.z > 0 ? -1 : 1;                                   // stay on the open side, away from the walls
    const a = p.psi + side * (Math.PI / 2 + Math.sin(state.orbit) * 1.05), r = 6.0 + Math.sin(state.orbit * 0.7) * 0.7;
    camPos.set(p.x + Math.sin(a) * r, p.y + 1.0 + Math.sin(state.orbit * 0.5) * 0.3, p.z + Math.cos(a) * r);
    camLook.set(p.x, p.y + 0.55, p.z); fov = 42;
    camera.position.lerp(camPos, state.snap ? 1 : Math.min(1, dt * 3)); camera.up.copy(up); camera.lookAt(camLook);
  } else if (state.camMode === 0) {
    const back = input.lookBack ? -1 : 1;
    const velA = Math.atan2(p.v, Math.max(8, speed)) * 0.5;       // lean the camera into slides a little
    const a = p.psi + velA + input.lookX * 0.9;
    const dist = 4.9 + speed * 0.009, h = 1.42 + speed * 0.003;
    tmpV.set(p.x - Math.sin(a) * dist * back, p.y + h, p.z - Math.cos(a) * dist * back);
    if (state.snap) camPos.copy(tmpV); else { const k = 1 - Math.exp(-dt * 9); camPos.x += (tmpV.x - camPos.x) * k; camPos.z += (tmpV.z - camPos.z) * k; camPos.y += (tmpV.y - camPos.y) * (1 - Math.exp(-dt * 5)); }
    { let want = 0; for (const c of race.cars) { if (c === p || c.removed) continue; const dx = camPos.x - c.x, dz = camPos.z - c.z, sn = Math.sin(c.psi), cs = Math.cos(c.psi), a = Math.abs(dx * cs - dz * sn), b = Math.abs(dx * sn + dz * cs); if (a < 1.7 && b < 3.6) want = Math.max(want, Math.min(1, (1.7 - a) * 2, (3.6 - b) * 1.4)); } state.lift = (state.lift || 0) + ((p.pitTimer > 0 ? 1.5 : want * 0.75) - (state.lift || 0)) * Math.min(1, dt * 7); }
    camLook.set(p.x + fwd.x * 2.2 * back, p.y + 0.9, p.z + fwd.z * 2.2 * back);
    camera.position.copy(camPos); camera.position.y += state.lift; camera.up.copy(up); camera.lookAt(camLook);
    fov = 46 + smooth(20, 90, speed) * 12;
  } else if (state.camMode === 1 || state.camMode === 2 || state.camMode === 4) {
    const v = visuals[p.id].root;
    const pod = state.camMode === 4, local = pod ? tmpV.set(0, 1.4, -0.5) : state.camMode === 1 ? (eyeView() ? tmpV.set(0, 0.75, 0.05) : tmpV.set(0, 1.17, 0.1)) : tmpV.set(0, 0.62, 1.75);
    camera.position.copy(local).applyQuaternion(v.quaternion).add(v.position);
    tmpV2.set(Math.sin(input.lookX * 1.2), pod ? (input.lookBack ? -0.1 : -0.27) : state.camMode === 1 ? (eyeView() ? 0.005 : -0.12) : -0.02, Math.cos(input.lookX * 1.2) * (input.lookBack ? -1 : 1)).applyQuaternion(v.quaternion);
    camera.up.set(0, 1, 0).applyQuaternion(v.quaternion);
    camera.lookAt(tmpV.copy(camera.position).add(tmpV2));
    fov = (pod ? 62 : 72) + smooth(30, 90, speed) * 8;
    if (state.camMode === 1 && eyeView()) fov = eyeCam(p, dt, speed);
  } else if (state.camMode === 5 || state.camMode === 6) {           // replay only: a helicopter behind the car, and a tracking shot from the front
    const hel = state.camMode === 5 && !(track.tun[p.idx] > 0), a = p.psi, d = hel ? -17 : 7.5, sd = hel ? 6 : 2.6;
    tmpV.set(p.x + Math.sin(a) * d + Math.cos(a) * sd, p.y + (hel ? 11 : 1.1), p.z + Math.cos(a) * d - Math.sin(a) * sd); if (state.snap) camPos.copy(tmpV); else camPos.lerp(tmpV, 1 - Math.exp(-dt * (hel ? 3 : 14)));
    camera.position.copy(camPos); camera.position.y = Math.max(camera.position.y, heightAt(camPos.x, camPos.z, p.idx) + 0.5); camera.up.copy(up); camera.lookAt(p.x + Math.sin(a) * (hel ? 7 : 0), p.y + 0.6, p.z + Math.cos(a) * (hel ? 7 : 0)); fov = hel ? 46 : 38;
  } else {
    const q = state.focus || p;
    let best = state.tvSpot, bd = 1e9;
    const cur = tvSpots[state.tvSpot];
    if (!cur || cur.pos.distanceTo(visuals[q.id].root.position) > 170 || ((q.idx - cur.i + track.n) % track.n) < track.n / 2 && ((q.idx - cur.i + track.n) % track.n) > 45) {
      for (let k = 0; k < tvSpots.length; k++) { const ahead = (tvSpots[k].i - q.idx + track.n) % track.n; if (ahead > 15 && ahead < bd) { bd = ahead; best = k; } }
      state.tvSpot = best;
    }
    const s = tvSpots[state.tvSpot];
    camera.position.copy(s.pos); camera.up.copy(up);
    camLook.set(q.x, q.y + 0.6, q.z); camera.lookAt(camLook);
    fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(4.6 / Math.max(9, s.pos.distanceTo(camLook)))), 7, 55);
  }
  // speed shake and kerb rumble
  if (state.mode === 'race' && state.camMode !== 3 && !(state.intro > 0)) {
    const amp = (smooth(55, 95, speed) * 0.012 + (p.surface === 1 ? 0.025 : p.surface >= 2 ? 0.04 * Math.min(1, speed / 20) : 0) + state.shake + (p.flat || 0) * 0.02 * smooth(15, 50, speed)) * (state.camMode === 0 ? 1 : 0.5);
    camera.position.x += (Math.random() - 0.5) * amp; camera.position.y += (Math.random() - 0.5) * amp;
  }
  state.shake *= Math.max(0, 1 - dt * 6);
  if (camera.aspect < 1) fov = Math.min(88, fov / Math.pow(camera.aspect, 0.8));     // portrait: widen so the car is not cropped
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (state.snap ? 1 : Math.min(1, dt * 4)); camera.updateProjectionMatrix(); }
  state.snap = false;
}

// ------------------------------------------------------------------ frame
const lampOrder = [], _gl = {};
function updateLamps() {
  const p = race.player, lamps = track.lamps;
  if (!lampOrder.length) for (let i = 0; i < lamps.length; i++) lampOrder.push(i);
  const fx = state.mode === 'menu' ? p.x : camera.position.x * 0.4 + p.x * 0.6, fz = state.mode === 'menu' ? p.z : camera.position.z * 0.4 + p.z * 0.6;
  lampOrder.sort((a, b) => ((lamps[a].x - fx) ** 2 + (lamps[a].z - fz) ** 2) - ((lamps[b].x - fx) ** 2 + (lamps[b].z - fz) ** 2));
  camera.updateMatrixWorld();
  for (let k = 0; k < NUM_SPOT; k++) U.uSpotPos.value[k].copy(lamps[lampOrder[k]]).applyMatrix4(camera.matrixWorldInverse);
}

let last = 0, fpsAcc = 0, fpsN = 0, fpsShown = '', slowT = 0;
const STEP = 1 / 120;
function stepFrame(dt) {
  dt = Math.min(dt, 0.1);
  const evs = input.take();
  const pin = input.poll(dt);
  if (state.title) { if (evs.includes('accept') || evs.includes('pause')) enter(); return; }
  if (state.autopilot && state.mode === 'race') aiControl(race.player, state.autopilot, track, race.cars, dt, pin, race.raceTime);
  document.body.classList.toggle('pad', input.padConnected);
  pin.drs = false; const gasTap = pin.throttle > 0.5 && !(state.gasWas > 0.3); state.gasWas = pin.throttle; pin.launch = !comms.open && (evs.includes('accept') || gasTap); comms.update(dt);
  for (const e of evs) {
    if (state.rw) { if (e === 'accept' || e === 'rewind') closeRewind(true); else if (e === 'back' || e === 'pause') closeRewind(false); else if (e === 'left' || e === 'right') state.rw.t = clamp(state.rw.t + (e === 'left' ? 0.5 : -0.5), 1, state.rw.max); continue; } if (e === 'rewind') { openRewind(); continue; } if (e === 'status') { if (state.mode === 'race') hud.status(); continue; }
    if (state.photo) { if (e === 'back' || e === 'pause') { if ($('shot').hidden) closePhoto(); else $('shot').hidden = true; } else if (e === 'accept') takePhoto(); continue; }
    if (state.mode === 'race' && !state.paused && !(state.intro > 0)) { if (!comms.open && (e === 'radio' || (input.padConnected && (e === 'left' || e === 'right')))) { openRadio(); continue; } if (comms.open && (e === 'radio' || e === 'accept' || e === 'back' || e[0] === 'n' || input.padConnected) && comms.key(e)) continue; if (e === 'drs') state.wantDrs = true; else if (e === 'mode') setMode((race.player.mode + 1) % 3); else if (input.padConnected && (e === 'up' || e === 'down')) setMode(race.player.mode + (e === 'up' ? 1 : -1)); }
    if (state.mode === 'done') { if (['up', 'down', 'left', 'right', 'accept'].includes(e)) modalNav(e); continue; }
    if (state.mode === 'menu') { if (['up', 'down', 'left', 'right', 'accept'].includes(e)) menuNav(e); }
    else if (state.intro > 0 || state.mode === 'podium') { if (e === 'accept' || e === 'pause') skipScene(); }
    else if (e === 'pause') togglePause();
    else if (e === 'camera') { if (state.mode === 'replay') { const l = [0, 4, 1, 2, 3, 5, 6]; state.camMode = l[(l.indexOf(state.camMode) + 1) % l.length]; state.tvSpot = -1; state.dirK = null; snapCamera(); repSync(); cutHere(); } else nextCam(); }
    else if (e === 'pitToggle' && state.mode === 'race') togglePit();
    else if (e === 'accept' && race.state === 'form' && state.mode === 'race' && !state.paused) race.endForm();
    else if (e === 'reset') resetPlayer();
    else if (state.paused && e === 'back') togglePause(false);
  }
  if (state.capT > 0 && (state.capT -= dt) <= 0) $('cap').className = '';
  input.menuOpen = comms.open; const p = race.player; if (comms.open && (state.mode !== 'race' || p.retired || p.finished)) comms.close();
  if (state.mode === 'podium') { state.podT -= dt; podium.update(dt); if (state.podT <= 0) endPodium(); }
  if (state.intro > 0) { state.intro -= dt; if (evs.length) state.intro = 0; if (state.intro <= 0) { state.intro = 0; endIntro(); } }
  else if (state.mode === 'race' && state.rw) {      // choosing where to go back to
    const w = state.rw, b = $('rwBar'); if (input.padConnected && Math.abs(pin.steer) > 0.2) w.t = clamp(w.t + pin.steer * dt * 5, 1, w.max); if (Math.abs(+b.value - w.t) > 0.06) b.value = w.t;
    w.shown += (w.t - w.shown) * Math.min(1, dt * 9); replay.apply(Math.max(0, replay.length - 0.15 - w.shown), race, 0); $('rwT').textContent = `-${w.t.toFixed(1)} s`;
  } else if (state.mode === 'race' && !state.paused && state.rwHold > 0) state.rwHold -= dt;
  else if (state.mode === 'race' && !state.paused) {
    input.setSlow(p.u < 1.5);
    state.acc += dt;
    let n = 0;
    while (state.acc >= STEP && n < 14) { if (state.wantDrs) { state.wantDrs = false; pin.drs = pressDrs(); } if (state.script) state.script(STEP); else race.step(STEP, pin); pin.drs = false; if (race.state !== 'grid') { replay.record(STEP, race); if (state.rwLeft > 0 && !race.player.retired) rewind.tick(STEP, race, () => ({ pos: state.lastPos, passes: state.passes, led: state.led })); if (p.lap >= 0 && !p.finished) ghost.record(race.raceTime - p.lapStart, p);
        if (!race.solo && !p.retired && !p.finished && race.raceTime > 4) { if (state.lastPos && p.pos < state.lastPos) { const o = race.order[p.pos]; if (o && !o.retired && !o.inPit && !p.inPit && Math.hypot(o.x - p.x, o.z - p.z) < 26 && !(o._passT > race.raceTime)) { o._passT = race.raceTime + 8; state.passes++; moment(`P${p.pos}, past ${o.name.split(' ').pop()}`, 'Lap ' + Math.max(1, p.lap + 1), p); trackside.excite(0.7); } } state.lastPos = p.pos; } } state.acc -= STEP; n++; pin.shiftUp = pin.shiftDown = false; }
    if (n === 14) state.acc = 0;
    for (const ev of race.events) {
      engineer.event(ev, race); if (settings.comment !== 'off') tvc.event(ev, race, state.pitT0 || 2.4);
      if (ev.startsWith('hit:')) { const n = ev.slice(4); if (inCareer() && !p.finished) hud.radio(n, Career.radio(settings.career, n, 'hit')); }
      else if (ev === 'green') trackside.greenT = 9;
      else if (ev === 'red') { hud.message('Race stopped', 4000, 'red'); audio.beep(520, 0.5, 0.15); }
      else if (ev === 'regrid') { snapCamera(); debris.clear(); fx.clear(); state.gridCut = 1; hud.message(race.redUsed ? 'Standing restart, new tyres fitted' : 'Take your place on the grid', 3000); }
      else if (ev.startsWith('punct:') && ev !== 'punct:YOU') { const n = ev.slice(6); hud.message(`${n.split(' ').pop()} has a puncture`, 2400); }
      else if (ev === 'punct:YOU') input.rumble(0.8, 0.8, 300);
      else if (ev === 'go') { moment('Lights out', track.name, p, 'start'); trackside.greenT = 6; trackside.excite(1); if (hud.rival) hud.radio(hud.rival, settings.career.quote); audio.beep(1320, 0.5, 0.16); hud.lights(0, false); }
      else if (ev === 'sector') { hud.sectors(p); }
      else if (ev === 'lap') { const best = p.lastLap <= p.bestLap, fast = race.fastest && race.fastest.name === p.name && Math.abs(race.fastest.t - p.lastLap) < 1e-6; if (p.pos === 1 && !race.solo) state.led++; if (session() === 'practice' && !p.lastBad) { state.prac.clean++; state.prac.best = state.prac.best ? Math.min(state.prac.best, p.lastLap) : p.lastLap; } if (p.lastBad && race.solo) hud.message('Lap deleted, track limits', 3000, 'red'); else if (!p.lastBad && ghost.finish(p.lastLap) && race.solo && session() === 'trial') hud.message('New record  ' + fmtTime(p.lastLap), 3500, 'purple'); else hud.message((fast && !race.solo ? 'Fastest lap  ' : best ? 'Personal best  ' : 'Lap time  ') + fmtTime(p.lastLap), 3000, fast ? 'purple' : best ? 'green' : ''); }
      else if (ev === 'box') hud.message('Pit lane, speed limiter on', 1800);
      else if (ev === 'pit') { audio.wheelGun(); state.pitT0 = p.pitTimer; }
      else if (ev.startsWith('launch:')) { const v = ev.slice(7); state.react = +v || 9; if (chal() && chal().pit) state.finishT = 2.2; hud.message(v === 'early' ? 'Too early, the crew held you' : v === 'slow' ? 'Slow release, press A or gas on green' : `Reaction ${v}s${+v < 0.22 ? ', perfect release' : ''}`, 2600, v === 'early' ? 'red' : +v < 0.3 ? 'green' : ''); }
      else if (ev === 'pitdone') hud.message(`Stop ${(state.pitT0 || 2.4).toFixed(1)}s, ${({ inter: 'intermediate' }[p.compound] || p.compound)} tyres fitted`, 3500, 'green');
      else if (ev === 'crash') { audio.crash(Math.max(8, p.damage * 24)); if (p.damage > 0.2) moment('Contact', 'Lap ' + Math.max(1, p.lap + 1), p, 'crash'); }
      else if (ev.startsWith('dnf:') && ev !== 'dnf:YOU') { const c = race.cars.find((q) => q.name === ev.slice(4)); if (c) moment(`${c.name} is out`, race.blew === c.name ? 'Engine failure' : c.brk & 64 ? 'The car is on fire' : 'Heavy crash', c, 'crash'); }
      else if (ev.startsWith('limits:')) hud.message(`Track limits, warning ${ev.slice(7)} of 3`, 2800, 'yellow');
      else if (ev === 'deleted' && session() !== 'quali') hud.message('Track limits, this lap will not count', 2400, 'yellow');
      else if (ev.startsWith('pen:')) { const [, n, sec, why] = ev.split(':'); hud.message(n === 'YOU' ? `${sec} second penalty, ${why}` : `${n.split(' ').pop()} +${sec}s, ${why}`, n === 'YOU' ? 4500 : 2400, n === 'YOU' ? 'red' : ''); }
      else if (ev === 'part') { state.shake = 0.3; hud.status(5, true); }
      else if (ev === 'debris') { state.shake = 0.35; audio.crash(9); input.rumble(1, 0.7, 180); hud.message('You hit debris', 1800, 'red'); }
      else if (ev === 'out') { if (p.blew) engineer.event('blown', race); moment('Out of the race', p.blew ? 'Engine failure' : p.brk & 64 ? 'The car is on fire' : 'Race over', p, 'crash'); hud.message('You are out of the race', 4000, 'red'); audio.crash(p.blew ? 6 : 22); state.shake = 0.5; state.finishT = state.rwLeft > 0 ? 9 : 5; }
      else if (ev === 'finish') { if (!race.solo) { moment(p.pos === 1 ? 'You win' : `Finished P${p.pos}`, 'Chequered flag', p, 'finish'); trackside.excite(1); if (p.pos === 1) trackside.celebrate(14); } hud.message(race.solo ? 'Lap complete  ' + fmtTime(p.lastLap) : 'Chequered flag', 4000); state.finishT = race.solo ? 1.6 : p.pos === 1 ? 6 : 4; }
    }
    race.events.length = 0;
    if (state.t1 !== state.t0 && race.state !== 'grid' && (state.clkT -= dt) <= 0) { state.clkT = 0.6; const L = race.order[0], k = clamp((L.finished ? 1 : L.dist / (race.laps * track.length)), 0, 1), t = lerp(state.t0, state.t1, k); if (t > race.clock) { race.clock = t; if (Math.abs(t - sky.time) > 0.003) sky.drift(t); } }
    for (const h of race.haz) if (!h.warn && h.rest > 0.5 && Math.abs(h.d) < 7.5) { const g = ((h.i - p.idx + track.n) % track.n) * track.ds; if (g > 70 && g < 330 && !p.inPit) { h.warn = 1; engineer.add(`Debris on the road ahead. Keep ${h.d > 0 ? 'left' : 'right'}.`, 5); } }
    if (race.state === 'grid') { if (race.lights !== state.lastLights && race.lights > 0) audio.beep(660, 0.16, 0.12); state.lastLights = race.lights; hud.lights(race.lights, true); for (let k = 0; k < 5; k++) track.startLamps[k].emissiveIntensity = k < race.lights ? 9 : 0; }
    else if (state.lastLights) { state.lastLights = 0; for (let k = 0; k < 5; k++) track.startLamps[k].emissiveIntensity = 0; }
    if (state.finishT > 0) { state.finishT -= dt; if (state.finishT <= 0) showResults(); }
    engineer.update(dt, race); if (settings.comment !== 'off') tvc.update(dt, race); hud.flag(race.red ? 'red' : race.state === 'form' ? 'form' : p.punct > 0 && !p.pitRequest && !p.inPit ? 'punct' : race.sc ? (race.sc.phase === 'in' ? 'scin' : 'sc') : track.yellow && ((track.yellow.idx - p.idx + track.n) % track.n) * track.ds < 500 ? 'yellow' : p.blue ? 'blue' : null);
    // rival radio: they react when you swap places on the road
    if (hud.rival && race.raceTime > 12 && !p.finished) {
      state.rvT -= dt; const rc = race.cars.find((c) => c.name === hud.rival), ahead = rc && rc.pos < p.pos, near = rc && Math.hypot(rc.x - p.x, rc.z - p.z) < 45;
      if (state.rvAhead !== null && ahead !== state.rvAhead && near && state.rvT <= 0) { hud.radio(hud.rival, Career.radio(settings.career, hud.rival, ahead ? 'win' : 'pass')); state.rvT = 14; }
      state.rvAhead = ahead;
    }
    if (p.hit > 4) { state.shake = Math.min(0.25, p.hit * 0.012); input.rumble(1, 1, 220); }
    else if (p.surface === 1 || p.lockF || p.spinR) input.rumble(0.5, 0.2, 60);
    else if (p.surface >= 2 && Math.abs(p.u) > 5) input.rumble(0.3, 0.6, 60);
    $('resetBtn').hidden = !((p.offTrack > 2.5 && !p.inPit) || (Math.abs(p.u) < 1.5 && race.state === 'race' && race.raceTime > 5 && p.pitTimer <= 0 && !p.inPit && (p.surface >= 2 || Math.abs(Math.atan2(Math.sin(p.psi - Math.atan2(track.tx[p.idx], track.tz[p.idx])), Math.cos(p.psi - Math.atan2(track.tx[p.idx], track.tz[p.idx])))) > 1.3)));
  }
  if (state.mode === 'replay') {
    if (state.repPlay) state.repT += dt * state.repRate; direct();
    if (state.hlp && state.repPlay) { const c = state.hlp.list[state.hlp.k], a = state.repT - c.t; state.repRate = c.kind === 'crash' && a > -0.5 && a < 1.3 ? 0.35 : c.kind === 'pass' && a > -1 && a < 0.6 ? 0.6 : 1; if (a > 3 || state.repT >= replay.length - 0.25) nextClip(); }
    if (state.mode !== 'replay') return;
    if (state.repT >= replay.length - 0.2) { state.repT = replay.length - 0.2; if (state.repPlay) { state.repPlay = false; $('repPlay').textContent = 'Play'; } }
    replay.apply(state.repT, race, state.repPlay ? dt * state.repRate : 0);
    $('repBar').value = state.repT / replay.length; if (race.clock && Math.abs(race.clock - sky.time) > 0.05) sky.drift(race.clock);
  }
  // visuals
  const night = sky.night, cut = !!state.snap, spot0 = state.tvSpot;
  for (const c of race.cars) {
    const v = visuals[c.id]; v.update(c, night, track.wet);
    // parts that just broke off become loose debris (this also works in replays)
    const nw = (c.brk || 0) & ~(v._brk || 0); if (nw & 512) v.tint = ((c.isPlayer && myLivery()) || TEAMS[c.team]).c1; if (nw & 384) debris.shards(c, (c.isPlayer && myLivery()) || TEAMS[c.team], 7, 2.5);
    if (nw) { const t = (c.isPlayer && myLivery()) || TEAMS[c.team]; if (nw & 1) debris.shards(c, t, 14, 2.5); if (nw & 2) debris.shards(c, t, 10, -2.2); if (state.mode === 'replay') { if (nw & 1) debris.wing(c, 'fw', t); if (nw & 2) debris.wing(c, 'rw', t); if (nw & 128) debris.wing(c, 'fl', t); if (nw & 256) debris.wing(c, 'fr', t); if (nw & 1024) debris.wing(c, 'fp', t); if (nw & 4096) debris.wing(c, 'rear', t); } [[4, 0.82, 1.8], [8, -0.82, 1.8], [16, 0.82, -1.8], [32, -0.82, -1.8]].forEach(([b, x, z]) => { if (nw & b) { if (state.mode === 'replay') debris.wheel(c, x, z); debris.shards(c, t, 6, z); } }); if (!c.isPlayer && (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2 < 6400) audio.crash(12); }
    v._brk = c.brk || 0;
  }
  const foc = state.photo ? state.photo.car : state.focus || p;
  updateCamera(dt);
  for (const c of race.cars) {
    const v = visuals[c.id], d = v.root.position.distanceTo(camera.position); v.driverHidden = c === foc && state.camMode === 1 && eyeView() && !state.testCam && !state.photo && (state.mode === 'race' || state.mode === 'replay') && !(state.intro > 0);
    if (false && (state.scrT = (state.scrT || 0) - dt) <= 0) { state.scrT = 0.1; const sp = Math.max(0, p.u) * (settings.units === 'mph' ? 2.237 : 3.6), o = race.order[p.pos - 2], g = o && !race.solo ? Math.abs(o.dist - p.dist) / Math.max(30, p.u) : 0; v.drivers[0].screen({ rev: clamp((p.rpm - 6000) / 6200, 0, 1), gear: p.u < 0.5 ? 'N' : String(p.gear), speed: String(Math.round(sp)), gain: g ? '-' + g.toFixed(1) : '', gainCol: '#ffffff', pos: p.pos, wear: Math.round((1 - p.wear) * 100), bat: p.battery }); }
    v.setLOD(c === p || c === foc ? 0 : d < quality.lodHi ? 0 : d < quality.lodMid ? 1 : 2);
    v.far(c === p || c === foc || state.camMode === 3 || state.photo || state.mode !== 'race' || state.intro > 0 ? 0 : d);
    v.blob.visible = v.contact.visible = d < 90;
    camera.getWorldDirection(tmpV2); const back = c !== p && c !== foc && state.mode === 'race' && !state.photo && (c.x - camera.position.x) * tmpV2.x + (c.z - camera.position.z) * tmpV2.z < (state.camMode === 1 ? -110 : -14);
    v.root.visible = !c.removed && !back && (state.mode === 'podium' ? state.podTop.includes(c) : c === p || c === foc && state.mode === 'replay' || state.photo || state.camMode === 3 || state.mode === 'menu' || state.intro > 0 || !insideCar(c));   // never let a rival fill the camera
  }
  sideCars(state.paused ? 0 : dt, state.mode === 'race' && !(state.intro > 0) && !race.solo && race.state === 'race' && !p.finished && !p.retired);
  { const drive = state.mode === 'race' && !(state.intro > 0) && !state.photo && state.camMode !== 3; spotter.update(dt, race, camera, { active: drive && !state.paused && !p.finished && !p.retired && race.state === 'race', lights: !state.photo && state.mode !== 'podium' && state.mode !== 'menu', tags: settings.tags !== 'off', metric: settings.units !== 'mph', h: renderer.domElement.height, beep: () => { audio.beep(980, 0.07, 0.1); audio.beep(980, 0.07, 0.1, 0.12); } }); }
  track.lineMesh.visible = state.showLine && state.mode !== 'podium' && !(state.intro > 0) && state.camMode !== 3 && state.mode !== 'replay' && !state.photo;
  if (state.mode === 'race') debris.sync(race.haz, track, (h) => (h.own === p.id && myLivery()) || TEAMS[h.team], camera);
  if (state.mode !== 'done' && !state.paused) debris.update(state.mode === 'replay' ? (state.repPlay ? dt * state.repRate : 0) : dt);
  if ((track.screen.t -= dt) <= 0) { track.screen.t = 1; drawScreens(track, race, track.name); } if (track.wheelMesh) track.wheelMesh.rotation.z += dt * 0.03;
  crew.update(race, camera, state.paused ? 0 : dt, state.mode === 'race'); if (p.pitTimer > 0 && state.mode === 'race') hud.message('Pit stop  ' + Math.max(0, (state.pitT0 || 0) - p.pitTimer).toFixed(1) + 's' + (p.pitTimer < 1.4 ? '  Wait for green' : ''), 300); else if (p.launchT > 0 && state.mode === 'race') hud.message(p.jumped ? 'Too early' : 'Go, go, go', 300, p.jumped ? 'red' : 'green');
  safetyCar.update(state.mode === 'race' ? race.sc : null, track, dt, U.uTime.value);
  { const gs = race.solo && state.mode === 'race' && p.lap >= 0 && !p.finished ? ghost.at(race.raceTime - p.lapStart) : null, near = gs && (gs.x - camera.position.x) ** 2 + (gs.z - camera.position.z) ** 2 < 25; ghostCar.root.visible = !!gs && !near;
    if (gs) { track.locate(gs.x, gs.z, state.ghI === undefined ? -1 : state.ghI, _gl); if (Math.hypot(gs.x - track.px[_gl.i], gs.z - track.pz[_gl.i]) > 40) track.locate(gs.x, gs.z, -1, _gl); state.ghI = _gl.i; const y = heightAt(gs.x, gs.z, _gl.i); ghostCar.update({ ...gs, y, slopeF: 0, slopeS: 0, pitch: 0, roll: 0, wheelSpin: 0, brake: 0, compound: 'hard' }, 0); ghostCar.blob.visible = ghostCar.contact.visible = false; } }
  if (state.mode !== 'done' && !state.paused) trackside.update(state.mode === 'replay' && !state.repPlay ? 0 : dt, race, camera, sky.night, fx, { heli: settings.heli !== 'off' && quality.bloom, podium: state.mode === 'podium', rich: !!quality.tufts });
  { const inT = state.mode === 'race' || state.mode === 'replay', ci = state.camMode === 3 && !(state.intro > 0) && tvSpots[state.tvSpot] ? tvSpots[state.tvSpot].i : foc.idx, want = inT ? track.tunK[ci] || 0 : 0; state.tk = cut ? want : (state.tk || 0) + (want - (state.tk || 0)) * Math.min(1, dt * 9); sky.roof = state.tk; fx.shelter = state.tk; audio.tunnel(state.mode === 'race' && !state.paused ? state.tk : 0); }
  updateLamps();
  U.uTime.value = (U.uTime.value + dt) % 600; const sheen = (track.theme.sheen || 0) * night; U.uWet.value = Math.max(track.wet, sheen);
  { const s = track.shower; if (s) U.uShower.value.set(s.x, s.w, s.a, track.length); U.uDry.value = track.dry || 0; U.uRubber.value = track.rubber || 0.3; }
  if (skids && state.mode === 'race' && !state.paused && !(state.intro > 0)) skids.update(dt, race.cars, track.wet);
  sky.fog = race.fog * 0.8; storm.update(state.paused ? 0 : dt, !!race.storm && state.mode !== 'done', camera, (d, k) => { if (state.mode === 'race' && !state.paused) audio.thunder(d, k); }); sky.flash = storm.flash;
  state.rainSm = (state.rainSm === undefined ? race.rain : state.rainSm) + clamp(Math.max(race.rain, race.rainHere() * 0.75) - (state.rainSm || 0), -dt * 0.25, dt * 0.25); sky.setRain(Math.max(race.rain, state.rainSm > 0.05 ? state.rainSm : 0)); roadEnv(null);
  if (state.mode !== 'done' && !state.paused) fx.update(dt, race.cars, camera, race, night, renderer.domElement.height);
  for (const c of race.cars) c.hit = 0;
  sky.update(dt, visuals[foc.id].root.position, camera);
  if (bloom) bloom.strength = lerp(0.14, 0.42, night) + 0.12 * track.wet;
  sitDown(!!visuals[foc.id].driverHidden, foc, state.paused ? 0 : dt);
  if (state.mode === 'race') { rwButton();
    hud.update(race, dt, settings.fps === 'off' ? '' : fpsShown, p.lap >= 0 && !p.finished ? ghost.delta(race.raceTime - p.lapStart, p.idx) : null);
    audio.update(p, race.cars, state.intro > 0 ? 3 : state.camMode, camera, track.wet, Math.abs(p.z) < 60 && Math.abs(p.x) < 450 ? 1 + U.uCheer.value : 0.3 + U.uCheer.value * 0.5, dt, state.paused);
  }
  if (composer) {
    const moving = state.mode === 'podium' || (state.mode === 'race' && !state.paused) || (state.mode === 'replay' && state.repPlay);
    composer.track(dt, race.cars, foc, cut || spot0 !== state.tvSpot || !moving, state.camMode === 3 ? 1.35 : 0.95);
    const cine = state.intro > 0 || state.mode === 'podium' || state.mode === 'menu' || state.mode === 'replay' || state.camMode === 3 || !!state.testCam; document.body.classList.toggle('cine', state.intro > 0 || state.mode === 'podium' || state.mode === 'replay');
    const fd = state.mode === 'podium' ? camera.position.distanceTo(tmpV.set(40, 1.7, 0)) : camera.position.distanceTo(visuals[foc.id].root.position) - 0.8, ph = state.photo;
    renderer.toneMappingExposure = sky.exposure * (1 + 0.25 * (state.tk || 0) * (1 - night)) * (ph ? ph.exp : 1); composer.grade.material.uniforms.uFilt.value = ph ? ph.filt : 0;
    composer.lens.material.uniforms.uHaze.value = (1 - night) * (1 - Math.min(1, race.rain * 3)) * (1 - race.fog) * (track.theme.desert ? 1 : 0.55) * smooth(9, 12, sky.time) * smooth(18.5, 16.5, sky.time); composer.lens.material.uniforms.uHT.value = U.uTime.value;
    composer.film(state.testFocus || Math.max(1.5, fd), state.camMode === 1 || state.camMode === 2 || state.camMode === 4 ? ph ? ph.dof : (cine ? 0.5 : 0) : ph ? ph.dof : cine ? 1 : 0, sky.sunDir, (1 - night) * (1 - Math.min(1, race.rain * 2)) * lerp(0.12, 0.75, sky.low), sky.sun.color, night);
    if (!state.noRender) composer.render(dt, Math.max(track.wet, sheen, track.shower ? track.shower.a : 0), night, U.uTime.value);
  } else renderer.render(scene, camera);
}

function frame(t) {
  requestAnimationFrame(frame);
  const dt = last ? (t - last) / 1000 : 0.016; last = t;
  stepFrame(dt);
  // fps read-out and dynamic resolution
  fpsAcc += dt; fpsN++;
  if (fpsAcc >= 1) {
    const fps = fpsN / fpsAcc; fpsShown = Math.round(fps) + ' FPS'; fpsAcc = 0; fpsN = 0;
    if (!state.paused && !document.hidden && state.mode === 'race') autoTune(fps);
  }
}
// Keeps the frame rate up without flicker: sharpness first, then the costly effects. It only climbs back after a long
// smooth spell, and never to a level that already proved too slow.
const tune = { slow: 0, good: 0, cap: 1, tier: 0 };
const tuneKey = () => [settings.quality, settings.res, settings.perf].join();
function setTier(n) { tune.tier = n; if (composer) composer.tier(Math.min(2, n)); if (n >= 3) sky.setShadowQuality(0); }
function autoTune(fps) {
  if (settings.auto === 'off') return; const was = resScale, wasT = tune.tier, floor = tune.tier >= 2 ? 0.55 : 0.75;
  if (fps < 46) {
    tune.good = 0; if (fps > 30 && ++tune.slow < 2) return; tune.slow = 0;      // really slow: act at once, slightly slow: make sure first
    if (resScale > floor) { tune.cap = Math.max(0.55, resScale - 0.01); resScale = Math.max(floor, resScale - (fps < 30 ? 0.25 : 0.13)); resize(); } else if (tune.tier < 3) setTier(tune.tier + 1);
  } else { tune.slow = 0; if (fps > 57 && ++tune.good >= 12 && resScale < tune.cap - 0.08) { tune.good = 0; resScale = Math.min(tune.cap, resScale + 0.08); resize(); } }
  if (was !== resScale || wasT !== tune.tier) { settings.tuned = { k: tuneKey(), s: +resScale.toFixed(2), t: tune.tier }; save(); }      // start the next race at the speed this device can hold
}

const start = (data) => {
  if (data && typeof data === 'object') Object.assign(settings, data);
  quality = QUALITY[settings.quality] || QUALITY.Medium;
  boot().catch((e) => { console.error(e); $('loadTxt').textContent = 'Could not start: ' + (e && e.message ? e.message : e); });
};
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
