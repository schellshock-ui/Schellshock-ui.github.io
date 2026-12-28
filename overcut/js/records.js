// Lifetime numbers and trophies, kept with the settings.
export const freshRec = () => ({ races: 0, wins: 0, poles: 0, podiums: 0, fastest: 0, overtakes: 0, retired: 0, titles: 0, got: {} });
export const TROPHIES = [
  ['first', 'First points', 'Finish a race in the top ten', (r) => r.points], ['pod', 'On the podium', 'Finish in the top three', (r) => r.pos <= 3], ['win', 'Winner', 'Win a race', (r) => r.pos === 1],
  ['pole', 'One lap wonder', 'Take pole position', (r, a) => a.poles > 0], ['back', 'From last to first', 'Win after starting 15th or lower', (r) => r.pos === 1 && r.grid >= 15], ['clean', 'Clean hands', 'Finish with no damage, no warnings and no penalties', (r) => !r.retired && r.damage < 0.02 && !r.pen && !r.warn],
  ['rain', 'Rain master', 'Win a race in the rain', (r) => r.pos === 1 && r.wet], ['night', 'Night shift', 'Win at night', (r) => r.pos === 1 && r.night], ['elite', 'Elite', 'Win on Elite or Legend', (r) => r.pos === 1 && (r.diff === 'Elite' || r.diff === 'Legend')],
  ['wall', 'Threading the needle', 'Finish on the podium at Corvin Streets', (r) => r.pos <= 3 && r.track === 3], ['pass', 'Hundred up', 'Make 100 overtakes', (r, a) => a.overtakes >= 100], ['tunnel', 'Out of the tunnel', 'Win at Porto Rocca', (r) => r.pos === 1 && r.track === 6], ['tour', 'Grand tour', 'Finish a race at all eleven circuits', (r, a) => Object.keys(a.seen || {}).length >= 11], ['ten', 'Regular', 'Win ten races', (r, a) => a.wins >= 10], ['champ', 'World champion', 'Win a career season', (r, a) => a.titles > 0],
];
// add a finished race and return the names of any new trophies
export function addRace(a, r) {
  (a.seen = a.seen || {})[r.track] = 1; a.races++; a.overtakes += r.overtakes; if (r.retired) a.retired++; if (r.pos === 1) a.wins++; if (r.pos <= 3) a.podiums++; if (r.fast) a.fastest++;
  return check(a, r);
}
export function check(a, r) { const out = []; for (const [k, name, , f] of TROPHIES) if (!a.got[k] && f(r, a)) { a.got[k] = 1; out.push(name); } return out; }
export function renderRecords(a, $) {
  $('recNums').innerHTML = [['Races', a.races], ['Wins', a.wins], ['Podiums', a.podiums], ['Poles', a.poles], ['Fastest laps', a.fastest], ['Overtakes', a.overtakes], ['Retirements', a.retired], ['Titles', a.titles]].map(([n, v]) => `<div><b>${v | 0}</b><span>${n}</span></div>`).join('');
  $('recCount').textContent = `${Object.keys(a.got).length} of ${TROPHIES.length}`;
  $('recList').innerHTML = TROPHIES.map(([k, n, d]) => `<div class="li ${a.got[k] ? 'done' : 'no'}"><div>${n}<small>${d}</small></div><em>${a.got[k] ? 'Earned' : ''}</em></div>`).join('');
}
