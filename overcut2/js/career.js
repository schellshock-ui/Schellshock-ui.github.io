// Career mode: twelve race seasons with points, prize money, upgrades, team standings and rivals who remember what you did.
import { DRIVERS, NUMBERS, TEAMS, SEASON, POINTS, SPRINT_POINTS, UPGRADES, UPGRADE_MAX, upgradeCost } from './config.js';

// Each driver has a temper. `fight` is how hard they defend against you, `grudge` how fast they get angry.
const STYLES = {
  hothead: { label: 'Hothead', fight: 1, grudge: 1.5, pre: ['Stay out of my mirrors this weekend.', 'You want a war? Fine. Lights out.', 'I am not lifting for you. Ever.'], pass: ['Not a chance, back off!', 'That was MY corner!'], win: ['That is what happens when you mess with me.', 'Go cry to the stewards.'], lose: ['Enjoy it. It will not happen twice.', 'You got lucky.'], hit: ['Are you blind?!', 'You will pay for that one!'] },
  cold: { label: 'Ice cold', fight: 0.7, grudge: 0.8, pre: ['I looked at your data. You brake too early.', 'Nothing personal. I just drive faster.', 'You are a variable. I have accounted for it.'], pass: ['Predictable.', 'I will have that back in two laps.'], win: ['As calculated.', 'Your tyres gave up before you did.'], lose: ['Noted. I will adjust.', 'Good lap. Do not expect another.'], hit: ['Careless.', 'I will remember that.'] },
  joker: { label: 'Joker', fight: 0.6, grudge: 0.7, pre: ['Loser buys dinner. I like steak.', 'Try to keep up so the cameras get us both!', 'I named my rear wing after you. You will be seeing it a lot.'], pass: ['Hey! I was using that bit of road!', 'Ooh, spicy!'], win: ['Medium rare, please.', 'You looked great in my mirrors!'], lose: ['Okay okay, dinner is on me.', 'My rear wing is crying.'], hit: ['That will buff right out... right?', 'We are not THAT close, friend!'] },
  veteran: { label: 'Veteran', fight: 0.85, grudge: 1, pre: ['I was winning here before you had a licence.', 'Speed is easy, kid. Racing is hard.', 'Show me some respect and I will show you some room.'], pass: ['Good move, kid. Now hold it.', 'Do not get comfortable.'], win: ['Experience wins again.', 'Class dismissed.'], lose: ['Well driven. I mean it.', 'You are learning. Annoying.'], hit: ['Use your mirrors, rookie.', 'That is not how we race.'] },
  prodigy: { label: 'Prodigy', fight: 0.9, grudge: 1.2, pre: ['They say you are good. They say I am the future.', 'Pole, win, fastest lap. That is the plan.', 'Everyone is watching us two. Do not blink.'], pass: ['Watch me take it right back.', 'Is that all?'], win: ['The future is now.', 'Told you.'], lose: ['I am not done with you.', 'Next race is mine.'], hit: ['Seriously? Learn to race!', 'My team is reviewing that.'] },
};
const STYLE_OF = { 'L. Marchetti': 'veteran', 'T. Okafor': 'joker', 'A. Lindqvist': 'cold', 'R. Castellanos': 'hothead', 'M. van Dijk': 'prodigy', 'S. Nakagawa': 'cold', 'J. Whitlock': 'joker', 'P. Moreau': 'prodigy', 'E. Brennan': 'veteran', 'D. Kowalczyk': 'hothead', 'F. Almeida': 'joker', 'N. Haddad': 'hothead', 'C. Ashworth': 'cold', 'Y. Tanaka': 'prodigy', 'B. Lorenz': 'veteran', 'K. Mbeki': 'joker', 'H. Sorensen': 'cold', 'V. Petrov': 'hothead', 'G. Ferrand': 'prodigy', 'O. Reyes': 'hothead' };
const ROOKIES = ['I. Valdez', 'N. Osei', 'J. Halloran', 'T. Lindgren', 'R. Sato', 'M. Duarte', 'A. Novak', 'C. Bergeron', 'Z. Karimi', 'L. Fontaine', 'W. Achterberg', 'S. Moyo'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const styleOf = (d) => STYLES[d.style] || STYLES.cold;
export const lastName = (n) => n.split(' ').slice(1).join(' ');

export const newCareer = (team = 0) => upgradeSave({ season: 1, round: 0, cash: 600, team, points: {}, up: { engine: 0, aero: 0, chassis: 0, tyres: 0, crew: 0 }, best: [], titles: 0 });

// fills in whatever an older save is missing, without touching its progress
export function upgradeSave(c) {
  if (!c) return c;
  if (!c.roster) {
    const mine = DRIVERS.findIndex((d) => d[1] === c.team);
    c.roster = DRIVERS.map((d, k) => ({ name: d[0], team: d[1], pace: d[2], no: NUMBERS[k], style: STYLE_OF[d[0]] || 'cold' })).filter((_, k) => k !== mine);
  }
  c.rivals = c.rivals || {}; c.news = c.news || []; c.history = c.history || []; c.rookies = c.rookies || 0;
  if (!Object.keys(c.rivals).length) {
    const mate = c.roster.find((d) => d.team === c.team), star = c.roster.filter((d) => d.team !== c.team && (d.style === 'hothead' || d.style === 'prodigy'))[Math.floor(Math.random() * 4)];
    if (mate) c.rivals[mate.name] = { heat: 18, w: 0, l: 0 };
    if (star) c.rivals[star.name] = { heat: 34, w: 0, l: 0 };
  }
  if (c.rep === undefined) { c.rep = 20 + Math.min(40, c.titles * 15 + (c.season - 1) * 5); c.salary = 120; c.mw = c.ml = 0; }
  if (!c.goals) newGoals(c);
  if (!c.quote) newQuote(c);
  return c;
}

// ---- sponsors: three goals for every race, paid if you deliver
const BACKERS = ['Kestrel', 'Novara', 'Orbital', 'Pyre Energy', 'Meridian', 'Voltis', 'Halcyon'];
function newGoals(c) {
  const exp = c.best.length ? Math.round(c.best.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, c.best.length)) : 12, top = Math.max(1, Math.min(10, exp - 1));
  const pool = [{ k: 'mate', t: 'Finish ahead of your teammate', p: 160 }, { k: 'pen', t: 'No penalties', p: 110 }, { k: 'gain', n: 3, t: 'Gain 3 places from the grid', p: 170 }, { k: 'fast', t: 'Set the fastest lap', p: 260 }, { k: 'dmg', t: 'Finish with under 10% damage', p: 130 }, { k: 'lead', t: 'Lead a lap', p: 220 }, { k: 'pass', n: 5, t: 'Make 5 overtakes', p: 150 }];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  c.goals = [{ k: 'pos', n: top, t: top === 1 ? 'Win the race' : `Finish P${top} or better`, p: 360 - top * 18 }, pool[0], pool[1]].map((g) => ({ ...g, by: pick(BACKERS) }));
}
const met = (g, x) => !x.retired && ({ pos: x.pos <= g.n, mate: x.mate && x.pos < x.mate, pen: !x.pen, gain: x.grid - x.pos >= g.n, fast: x.fast, dmg: x.damage < 0.1, lead: x.led > 0, pass: x.overtakes >= g.n }[g.k]);

// ---- contracts: your reputation decides who calls
export const teammate = (c) => c.roster.find((d) => d.team === c.team);
const strength = TEAMS.map((t, i) => [i, t.pace]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
export const repWord = (r) => (r >= 85 ? 'Legend' : r >= 65 ? 'Star' : r >= 45 ? 'Respected' : r >= 25 ? 'Known' : 'Rookie');
// ---- your own team takes over the last garage, with your livery's name and colours
export const OWN = 9, OWN_COST = 2500, FACTORY_MAX = 6; const ORIG = { ...TEAMS[OWN] };
export function syncTeam(c, liv) { Object.assign(TEAMS[OWN], { mark: undefined, finish: undefined }, ORIG); if (c && c.own) { const n = (liv.name || 'OVERCUT').trim() || 'OVERCUT'; Object.assign(TEAMS[OWN], { name: n[0] + n.slice(1).toLowerCase() + ' Racing', mark: n, short: n.slice(0, 3), c1: liv.c1, c2: liv.c2, c3: liv.c3, pattern: +liv.pat || 0, finish: liv.fin, pace: 0.974 + 0.005 * c.own.factory }); } }
export const factoryCost = (l) => 600 + l * 450;
const wage = (d) => Math.max(40, Math.round((d.pace - 0.98) * 9000 / 10) * 10);
const DEALS = [{ by: 'Meridian Bank', t: 'Steady', d: '+280 every race', pay: 280 }, { by: 'Pyre Energy', t: 'Big nights', d: '+90 every race, +450 for a podium', pay: 90, pod: 450 }, { by: 'Voltis', t: 'All or nothing', d: '+1300 for a win', pay: 0, win: 1300 }];
export function found(c) {
  if (c.own || c.cash < OWN_COST) return false; c.cash -= OWN_COST; const old = c.team, seat = c.roster.filter((d) => d.team === OWN); if (old !== OWN && seat.length > 1) seat.sort((a, b) => a.pace - b.pace)[0].team = old;
  c.team = OWN; c.own = { factory: 0, deal: -1 }; c.offers = null; c.salary = 0; c.mw = c.ml = 0; c.news.unshift('You are now a team owner. Pick a sponsor and get to work.'); return true;
}
export function hire(c, name) { const d = c.roster.find((x) => x.name === name), m = c.roster.find((x) => x.team === c.team); if (!d || !m || c.cash < wage(d) * 2) return false; c.cash -= wage(d) * 2; m.team = d.team; d.team = c.team; c.mw = c.ml = 0; c.news.unshift(`${d.name} signs for your team.`); return true; }
export function build(c) { if (!c.own || c.own.factory >= FACTORY_MAX || c.cash < factoryCost(c.own.factory)) return false; c.cash -= factoryCost(c.own.factory); c.own.factory++; return true; }
function ownIncome(c, pos, lines) { if (!c.own) return 0; const d = DEALS[c.own.deal], m = teammate(c), w = m ? wage(m) : 0, got = d ? d.pay + (pos <= 3 && d.pod ? d.pod : 0) + (pos === 1 && d.win ? d.win : 0) : 0; lines.push(`Team books: ${d ? `${d.by} pays ${got}` : 'no title sponsor'}, ${m ? lastName(m.name) : 'teammate'} costs ${w}.`); return got - w; }
function ownHtml(c) {
  if (!c.own) return `<div class="plate"><small>Start your own team</small><b>Your name on the garage</b><span>Uses the name and colors from your Livery page. You hire the second driver, sign the title sponsor and build the factory. Costs ${OWN_COST} credits.</span></div><button class="act" data-own="found" ${c.cash < OWN_COST ? 'disabled' : ''}>${c.cash < OWN_COST ? `${OWN_COST - c.cash} credits short` : 'Start my team'}</button>`;
  const l = c.own.factory, m = teammate(c), full = l >= FACTORY_MAX, pool = c.roster.filter((d) => d.team !== c.team).sort((a, b) => b.pace - a.pace).filter((d, i) => i % 4 === (c.season + c.round) % 4).slice(0, 4);
  return `<div class="up"><div>Factory<small>faster cars for both</small></div><div class="pips">${Array.from({ length: FACTORY_MAX }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div><button data-own="build" ${full || c.cash < factoryCost(l) ? 'disabled' : ''}>${full ? 'MAX' : factoryCost(l)}</button></div>
    <div class="sub">Title sponsor</div>${DEALS.map((d, i) => `<div class="li"><div>${d.by}, ${d.t.toLowerCase()}<small>${d.d}</small></div>${c.own.deal === i ? '<em>Signed</em>' : `<button class="act" data-own="deal:${i}">Sign</button>`}</div>`).join('')}
    <div class="sub">Second driver <span>${m ? `${m.name}, ${wage(m)} a race` : ''}</span></div>${pool.map((d) => `<div class="li"><div>${d.name}<small>${styleOf(d).label}, speed ${Math.round((d.pace - 0.98) * 4000 + 20)}, ${wage(d)} a race</small></div><button class="act" data-own="hire:${d.name}" ${c.cash < wage(d) * 2 ? 'disabled' : ''}>Hire, ${wage(d) * 2}</button></div>`).join('')}`;
}
// ---- the media pen after a race: how you answer changes how people see you
export function interview(c, x) {
  const r = mainRival(c), rn = r ? lastName(r.name) : 'your rival', hit = x.hits > 0;
  const q = x.retired ? 'Your race ended early out there. What happened?' : hit ? `You made contact with ${x.hitName} today. Your side of it?` : x.pos === 1 ? 'You won it! Was it as easy as it looked?' : x.pos <= 3 ? 'A podium today. Could it have been a win?' : x.pos <= 10 ? 'Points in the bag. Happy with that?' : 'A tough day. What went wrong?';
  const pickA = (a) => a[Math.floor(Math.random() * a.length)];
  return { who: pickA(['Gridline TV', 'Pit Lane Weekly', 'The Racing Hour', 'Sector One']), q, a: [
    { t: hit ? 'That one was on me. I will say sorry.' : pickA(['The team did all of this, not me.', 'Honestly, the crew was brilliant today.']), out: hit ? `${x.hitName} respects that. Things cool down.` : 'The factory loves it. Your team chips in a 90 credit bonus.', f: () => { if (hit && c.rivals[x.hitFull]) c.rivals[x.hitFull].heat = Math.max(0, c.rivals[x.hitFull].heat - 22); else c.cash += 90; c.rep = Math.min(100, c.rep + 1); } },
    { t: x.retired ? 'I will be back, and I will be faster.' : pickA(['I drove a perfect race. Get used to it.', 'There is a lot more where that came from.']), out: x.pos <= 5 && !x.retired ? 'Fans love the confidence. Reputation up.' : 'Big words after a day like that. Reputation dips.', f: () => { c.rep = Math.max(0, Math.min(100, c.rep + (x.pos <= 5 && !x.retired ? 3 : -2))); } },
    { t: pickA([`Ask ${rn} who was quicker today.`, `${rn} should check the mirrors next time.`]), out: r ? `${rn} heard every word. The rivalry heats up, and so does the bounty for beating them.` : 'That made headlines.', f: () => { if (r) c.rivals[r.name].heat = Math.min(100, c.rivals[r.name].heat + 18); c.rep = Math.min(100, c.rep + 1); if (r) { c.news.unshift(`War of words with ${rn} after the race.`); newQuote(c); } } }] };
}
function newOffers(c) { if (c.own) { c.offers = null; return; }
  const now = strength.indexOf(c.team), reach = Math.max(0, Math.round(9 - c.rep / 9)), can = strength.filter((t, i) => t !== c.team && i >= reach && i <= now + 3).slice(0, 5);
  c.offers = can.sort(() => Math.random() - 0.5).slice(0, 2).map((t) => ({ team: t, sign: 200 + Math.round((c.rep * 6 + (10 - strength.indexOf(t)) * 25) / 10) * 10, pay: 90 + Math.round((c.rep * 1.6 + (10 - strength.indexOf(t)) * 9) / 5) * 5 }));
}
export function accept(c, i) { c.market = null;
  const o = c.offers[i], old = c.team, seat = c.roster.filter((d) => d.team === o.team); if (seat.length > 1) seat.sort((a, b) => a.pace - b.pace)[0].team = old;      // the slower driver there takes your old seat
  c.team = o.team; c.cash += o.sign; c.salary = o.pay; c.mw = c.ml = 0; c.offers = null; c.news.unshift(`You sign for ${TEAMS[o.team].name}.`);
}
export const decline = (c) => { c.offers = null; };

export function mainRival(c) {
  let best = null; for (const d of c.roster) { const r = c.rivals[d.name]; if (r && (!best || r.heat > best.heat)) best = { ...r, ...d }; }
  return best;
}
function newQuote(c) { const r = mainRival(c); c.quote = r ? pick(styleOf(r).pre) : ''; }
export const heatWord = (h) => (h >= 80 ? 'War' : h >= 60 ? 'Bitter' : h >= 35 ? 'Heated' : h >= 15 ? 'Tense' : 'Friendly');
export const goalCash = (c) => { const r = mainRival(c); return r ? 200 + Math.round(r.heat * 3) : 0; };

// what the race needs to know about the feud
export function raceRivals(c) { const o = {}; for (const d of c.roster) { const r = c.rivals[d.name]; if (r && r.heat >= 15) o[d.name] = { heat: r.heat, fight: styleOf(d).fight * Math.min(1, r.heat / 70) }; } return o; }
export function radio(c, name, kind) { const d = c.roster.find((x) => x.name === name); return d ? pick(styleOf(d)[kind]) : ''; }

export const rivalBoost = (c) => c.round * 0.0015 + (c.season - 1) * 0.005;
export function gridFor(c) {
  if (!c.best.length) return 14;
  const a = c.best.slice(-3); return Math.max(1, Math.round(a.reduce((s, x) => s + x, 0) / a.length));
}

// apply a finished race; returns the lines to show on the results screen
export function score(c, order, hits = {}, x = {}) {
  const lines = [], rival = mainRival(c), prize = goalCash(c);
  order.forEach((car, i) => { const k = car.isPlayer ? 'YOU' : car.name; c.points[k] = (c.points[k] || 0) + (POINTS[i] || 0); });
  const pos = order.findIndex((o) => o.isPlayer) + 1; let cash = Math.round(1000 - (pos - 1) * 38 + (pos <= 3 ? (4 - pos) * 150 : 0));
  // ---- feuds cool a little every week, then this race's drama is added
  for (const k in c.rivals) c.rivals[k].heat = Math.max(0, c.rivals[k].heat * 0.92 - 3);
  order.forEach((car, i) => {
    if (car.isPlayer) return; const d = c.roster.find((x) => x.name === car.name); if (!d) return;
    const gap = Math.abs(i + 1 - pos), hit = hits[car.name] || 0, g = styleOf(d).grudge;
    let add = (hit ? Math.min(24, 8 + hit * 5) * g : 0) + (gap === 1 ? 9 : gap === 2 ? 4 : 0) + (d.team === c.team ? 2 : 0);
    if (rival && d.name === rival.name) add += 7;
    if (add > 5 || c.rivals[d.name]) { const r = c.rivals[d.name] = c.rivals[d.name] || { heat: 0, w: 0, l: 0 }; r.heat = Math.min(100, r.heat + add * (1.15 - r.heat / 110)); if (pos < i + 1) r.w++; else r.l++; }
    if (hit && add > 14) c.news.unshift(`${lastName(d.name)} is furious after contact with you.`);
  });
  if (rival) {
    const rp = order.findIndex((o) => o.name === rival.name) + 1, beat = pos < rp;
    if (beat) c.cash += prize;
    lines.push(`${beat ? `You beat your rival ${lastName(rival.name)} (P${rp}): +${prize} credits.` : `${lastName(rival.name)} beat you (P${rp}).`} "${pick(styleOf(rival)[beat ? 'lose' : 'win'])}"`);
    c.news.unshift(beat ? `You finish ahead of ${lastName(rival.name)}.` : `${lastName(rival.name)} finishes ahead of you.`);
  }
  // ---- sponsors, teammate, reputation
  const mt = teammate(c), mp = mt ? order.findIndex((o) => o.name === mt.name) + 1 : 0; x.pos = pos; x.mate = mp;
  let paid = 0; for (const g of c.goals) if (met(g, x)) { paid += g.p; g.ok = true; }
  const done = c.goals.filter((g) => g.ok); lines.push(done.length ? `Sponsors: ${done.map((g) => `${g.t} (+${g.p})`).join(', ')}` : 'Sponsors: no goals met this time.');
  if (mp) { if (pos < mp) c.mw++; else c.ml++; }
  const expect = 3 + strength.indexOf(c.team) * 1.6, was = c.rep; c.rep = Math.max(0, Math.min(100, c.rep + Math.max(-6, Math.min(9, (expect - pos) * 0.9)) + (pos === 1 ? 4 : pos <= 3 ? 2 : 0) + (mp ? (pos < mp ? 1 : -1) : 0) - (x.pen ? 1 : 0)));
  if (Math.abs(c.rep - was) >= 1) lines.push(`Reputation ${c.rep > was ? 'up' : 'down'} to ${Math.round(c.rep)}.`);
  const own = ownIncome(c, pos, lines); c.cash += cash + paid + c.salary + own; c.best.push(pos); c.round++; c.offers = null; if (c.round === 6) newOffers(c);
  lines.unshift(`P${pos}: +${POINTS[pos - 1] || 0} points, +${cash} prize, +${c.salary} salary`);
  const next = mainRival(c); if (next && rival && next.name !== rival.name) { lines.push(`New main rival: ${next.name} (${heatWord(next.heat).toLowerCase()}).`); c.news.unshift(`${lastName(next.name)} is now your main rival.`); }
  if (c.round >= SEASON.length) endSeason(c, lines);
  if (c.offers && c.offers.length) lines.push('New contract offers are waiting for you.'); newGoals(c); c.news = c.news.slice(0, 7); newQuote(c); return lines;
}

// ---- sprint: a short race for a few points, and its result is the grid for Sunday
export const roundKey = (c) => `${c.season}.${c.round}`;
export const sprintDue = (c) => !!SEASON[c.round].sprint && !(c.sprint && c.sprint.key === roundKey(c));
export const sprintGrid = (c) => (c.sprint && c.sprint.key === roundKey(c) ? c.sprint.grid : null);
export function scoreSprint(c, order) {
  order.forEach((car, i) => { const k = car.isPlayer ? 'YOU' : car.name; c.points[k] = (c.points[k] || 0) + (SPRINT_POINTS[i] || 0); });
  const pos = order.findIndex((o) => o.isPlayer) + 1, cash = pos <= 8 ? (9 - pos) * 40 : 40; c.cash += cash; c.sprint = { key: roundKey(c), grid: order.map((o) => (o.isPlayer ? 'YOU' : o.name)) };
  return `P${pos}: +${SPRINT_POINTS[pos - 1] || 0} points, +${cash} credits. You start the Grand Prix from P${pos}.`;
}
// ---- driver market: good seasons earn better seats, and you choose who sits in the other car of your team
function transfers(c, table, lines) {
  const said = (t) => { c.news.push(t); lines.push(t); }, moved = new Set(), pts = (d) => c.points[d.name] || 0;
  for (const t of strength.slice(0, 6)) {
    if (moved.size >= 6 || t === c.team) continue; const here = c.roster.filter((d) => d.team === t && !moved.has(d.name)).sort((a, b) => pts(a) - pts(b))[0]; if (!here) continue;
    const up = c.roster.filter((d) => d.team !== c.team && strength.indexOf(d.team) > strength.indexOf(t) && !moved.has(d.name) && pts(d) > pts(here) + 4).sort((a, b) => pts(b) - pts(a))[0]; if (!up) continue;
    const old = up.team; up.team = t; here.team = old; moved.add(up.name); moved.add(here.name); said(`${up.name} earns a move to ${TEAMS[t].name}, ${here.name} goes to ${TEAMS[old].name}.`);
  }
  if (!moved.size) { const a = pick(c.roster.filter((d) => d.team !== c.team)), b = pick(c.roster.filter((d) => d.team !== a.team && d.team !== c.team)); [a.team, b.team] = [b.team, a.team]; said(`${a.name} moves to ${TEAMS[a.team].name}, ${b.name} to ${TEAMS[b.team].name}.`); }
}
export const askFor = (d) => Math.max(150, Math.round((d.pace - 0.984) * 95000 / 50) * 50);
function openMarket(c) { const pool = c.roster.filter((d) => d.team !== c.team).sort((a, b) => b.pace - a.pace), n = pool.length, r = () => Math.floor(Math.random() * 3); c.market = [pool[r()], pool[Math.floor(n * 0.4) + r()], pool[n - 1 - r()]].map((d) => d.name); }
export function signMate(c, name) {
  if (name === '-') { c.market = null; return true; } const d = c.roster.find((x) => x.name === name), m = teammate(c); if (!d || !m || c.cash < askFor(d)) return false;
  c.cash -= askFor(d); m.team = d.team; d.team = c.team; c.mw = c.ml = 0; c.market = null; c.news.unshift(`${d.name} is your new teammate. ${m.name} leaves for ${TEAMS[m.team].name}.`); return true;
}

function endSeason(c, lines) {
  const table = standings(c), rank = table.findIndex((r) => r.name === 'YOU') + 1, champ = table[0];
  if (rank === 1) c.titles++;
  c.history.unshift({ s: c.season, rank, champ: rank === 1 ? 'You' : champ.name, pts: c.points.YOU || 0 });
  lines.push(rank === 1 ? `You are the world champion of season ${c.season}.` : `Season ${c.season} is over. You finished P${rank}. ${champ.name} is champion.`);
  c.news = [rank === 1 ? 'You enter the new season as champion.' : `${champ.name} enters the new season as champion.`];
  // ---- driver market: the slowest scorer retires, a rookie arrives, and two drivers swap teams
  const ai = table.filter((r) => r.name !== 'YOU'), out = c.roster.find((d) => d.name === ai[ai.length - 1 - Math.floor(Math.random() * 3)].name);
  if (out) {
    let name = ROOKIES[c.rookies % ROOKIES.length]; if (c.roster.some((d) => d.name === name)) name += ' Jr'; c.rookies++;
    c.news.push(`${out.name} retires. Rookie ${name} joins ${TEAMS[out.team].name}.`); lines.push(c.news[c.news.length - 1]);
    delete c.rivals[out.name]; Object.assign(out, { name, pace: 0.99 + Math.random() * 0.01, style: pick(Object.keys(STYLES)) });
  }
  transfers(c, table, lines);
  for (const d of c.roster) d.pace = Math.min(1.002, Math.max(0.984, d.pace + (Math.random() - 0.5) * 0.005));
  for (const k in c.rivals) c.rivals[k].heat *= 0.7;
  newOffers(c); openMarket(c); lines.push('The driver market is open: pick your teammate on the Weekend page.'); c.season++; c.round = 0; c.points = {}; c.cash += 800; c.best = c.best.slice(-3);
}

export function standings(c) {
  return [{ name: 'YOU', team: c.team }, ...c.roster].map((r) => ({ ...r, pts: c.points[r.name] || 0 })).sort((a, b) => b.pts - a.pts || (b.name === 'YOU') - (a.name === 'YOU'));
}
export function teamStandings(c) {
  const t = TEAMS.map((x, i) => ({ i, name: x.name, pts: 0 })); for (const r of standings(c)) t[r.team].pts += r.pts;
  return t.sort((a, b) => b.pts - a.pts);
}

export function buy(c, key) {
  const l = c.up[key], cost = upgradeCost(l);
  if (l >= UPGRADE_MAX || c.cash < cost) return false;
  c.cash -= cost; c.up[key]++; return true;
}

export function render(c, $, trackName, onBuy, laps, onDeal, onOwn) {
  $('ownBox').innerHTML = ownHtml(c); for (const b of $('ownBox').querySelectorAll('[data-own]')) b.onclick = () => { const [k, v] = b.dataset.own.split(':'); if (k === 'found') found(c); else if (k === 'build') build(c); else if (k === 'deal') c.own.deal = +v; else hire(c, v); onOwn(); };
  const r = SEASON[c.round], h = Math.floor(r.time), m = Math.round((r.time - h) * 60), v = mainRival(c);
  $('crRound').textContent = `Season ${c.season}, round ${c.round + 1} of ${SEASON.length}${c.titles ? `, ${c.titles} title${c.titles > 1 ? 's' : ''}` : ''}`;
  $('crName').textContent = r.gp;
  $('crInfo').textContent = `${trackName(r.track)}, ${laps || r.laps} laps, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}, ${{ Changeable: 'mixed weather', Storm: 'thunderstorm' }[r.weather] || r.weather.toLowerCase()}${r.to ? ', into the night' : ''}${r.sprint ? (sprintDue(c) ? ', sprint weekend' : ', sprint done') : ''}`;
  $('crRival').hidden = !v;
  if (v) {
    $('rvName').innerHTML = `<i style="background:${TEAMS[v.team].c1}"></i>${v.name} <small>#${v.no}, ${styleOf(v).label.toLowerCase()}, ${TEAMS[v.team].name}</small>`;
    $('rvHeat').style.width = `${Math.round(v.heat)}%`; $('rvWord').textContent = heatWord(v.heat);
    $('rvQuote').textContent = `"${c.quote}"`; $('rvGoal').textContent = `Head to head ${v.w} to ${v.l}. Beat them for +${goalCash(c)} credits`;
  }
  const others = c.roster.filter((d) => c.rivals[d.name] && (!v || d.name !== v.name) && c.rivals[d.name].heat >= 10).sort((a, b) => c.rivals[b.name].heat - c.rivals[a.name].heat).slice(0, 3);
  $('rvOthers').hidden = !others.length; $('rvOthers').textContent = others.length ? 'Also watch: ' + others.map((d) => `${lastName(d.name)} (${heatWord(c.rivals[d.name].heat).toLowerCase()}, ${c.rivals[d.name].w}:${c.rivals[d.name].l})`).join(', ') : '';
  $('crNews').innerHTML = c.news.slice(0, 3).map((x) => `<div>${x}</div>`).join('');
  $('crOffers').innerHTML = c.offers && c.offers.length ? `<div class="sub">Contract offers</div>${c.offers.map((o, i) => `<div class="li"><div>${TEAMS[o.team].name}<small>Signing bonus ${o.sign}, ${o.pay} a race</small></div><button class="act" data-deal="${i}">Sign</button></div>`).join('')}<button class="ghost" data-deal="-1">Stay with ${TEAMS[c.team].name}</button>` : '';
  if (c.market) { const mt = teammate(c), ds = c.market.map((n) => c.roster.find((d) => d.name === n)).filter(Boolean); $('crOffers').innerHTML += `<div class="sub">Driver market <span>${c.cash} credits</span></div>${ds.map((d) => `<div class="li"><div>${d.name}<small>${styleOf(d).label}, speed ${Math.round((d.pace - 0.98) * 4000 + 20)}, now at ${TEAMS[d.team].name}</small></div><button class="act" data-mate="${d.name}" ${c.cash < askFor(d) ? 'disabled' : ''}>Sign, ${askFor(d)}</button></div>`).join('')}<button class="ghost" data-mate="-">Keep ${mt ? mt.name : 'your teammate'}</button>`; }
  for (const b of $('crOffers').querySelectorAll('[data-mate]')) b.onclick = () => { if (signMate(c, b.dataset.mate)) onOwn(); };
  for (const b of $('crOffers').querySelectorAll('[data-deal]')) b.onclick = () => onDeal(+b.dataset.deal);
  $('crGoals').innerHTML = c.goals.map((g) => `<div class="li"><div>${g.t}<small>${g.by}</small></div><em>+${g.p}</em></div>`).join('');
  const mt = teammate(c); $('ctTeam').innerHTML = `<i style="background:${TEAMS[c.team].c1}"></i>${TEAMS[c.team].name}`; $('ctInfo').textContent = c.own ? 'You own this team' : `${c.salary} credits a race`; $('ctMate').textContent = mt ? `Teammate ${mt.name}: ${c.mw === c.ml ? `level at ${c.mw}` : c.mw > c.ml ? `you lead ${c.mw} to ${c.ml}` : `they lead ${c.ml} to ${c.mw}`}` : '';
  $('ctRep').style.width = `${Math.round(c.rep)}%`; $('ctRepW').textContent = repWord(c.rep);
  $('crCal').innerHTML = SEASON.map((q, i) => `<div class="li ${i < c.round ? 'no' : i === c.round ? 'done' : ''}"><div>${q.gp}<small>${trackName(q.track)}, ${q.weather.toLowerCase()}${q.sprint ? ', sprint' : ''}</small></div><em>${i < c.round ? 'P' + (c.best[c.best.length - c.round + i] || '') : i === c.round ? 'Next' : ''}</em></div>`).join('');
  $('crCash').textContent = `${c.cash} credits`;
  $('crUp').innerHTML = Object.entries(UPGRADES).map(([k, u]) => { const l = c.up[k], full = l >= UPGRADE_MAX, cost = upgradeCost(l);
    return `<div class="up"><div>${u.name}<small>${u.info}</small></div><div class="pips">${Array.from({ length: UPGRADE_MAX }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div><button data-up="${k}" ${full || c.cash < cost ? 'disabled' : ''}>${full ? 'MAX' : cost}</button></div>`; }).join('');
  for (const b of $('crUp').querySelectorAll('button')) b.onclick = () => onBuy(b.dataset.up);
  const row = (i, col, name, mid, pts, me, rv) => `<tr class="${me ? 'me' : rv ? 'rv' : ''}"><td>${i + 1}</td><td><i style="background:${col}"></i>${name}</td><td>${mid}</td><td>${pts}</td></tr>`;
  $('crTable').innerHTML = standings(c).map((s, i) => row(i, TEAMS[s.team].c1, s.name === 'YOU' ? 'You' : s.name, TEAMS[s.team].short, s.pts, s.name === 'YOU', v && s.name === v.name)).join('');
  $('crTeams').innerHTML = teamStandings(c).map((t, i) => row(i, TEAMS[t.i].c1, t.name, '', t.pts, t.i === c.team)).join('');
  $('crHist').innerHTML = c.history.map((x) => `<div>Season ${x.s}: you P${x.rank} with ${x.pts} points, champion ${x.champ}</div>`).join(''); $('crHistH').hidden = !c.history.length;
}

// rebuild a lost career: n wins from n races, with believable points for everyone else
export function restore(c, team, n, cash) {
  c = c ? upgradeSave(c) : newCareer(team); c.round = n; c.cash = cash; c.best = Array(n).fill(1); c.points = { YOU: 25 * n };
  for (let r = 0; r < n; r++) c.roster.slice().sort((a, b) => b.pace * TEAMS[b.team].pace - a.pace * TEAMS[a.team].pace + (Math.random() - 0.5) * 0.012).slice(0, 9).forEach((d, i) => { c.points[d.name] = (c.points[d.name] || 0) + POINTS[i + 1]; });
  c.rep = Math.max(c.rep, 20 + n * 10); c.mw = Math.max(c.mw || 0, n); c.ml = 0; c.offers = null; c.news = [`${n} wins from ${n} races. The whole paddock is talking about you.`]; newGoals(c); newQuote(c); return c;
}
