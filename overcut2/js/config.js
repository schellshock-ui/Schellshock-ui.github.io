// Teams, drivers and tuning values. Everything here is original and fictional.
export const TEAMS = [
  { name: 'Corsa Vermiglio', short: 'CVM', c1: '#c4000f', c2: '#7a0008', c3: '#ffd21a', pattern: 3, pace: 1.000 },
  { name: 'Argent Meridian', short: 'ARG', c1: '#aeb6bd', c2: '#0b0d10', c3: '#00d7c2', pattern: 0, pace: 0.997 },
  { name: 'Halcyon Racing', short: 'HAL', c1: '#0e1b4d', c2: '#0a1233', c3: '#ffcf1f', pattern: 3, pace: 0.999 },
  { name: 'Solaris GP', short: 'SOL', c1: '#ff7a00', c2: '#101216', c3: '#1fa2ff', pattern: 1, pace: 0.996 },
  { name: 'Verdant Works', short: 'VER', c1: '#004d38', c2: '#002a20', c3: '#c8ff2e', pattern: 0, pace: 0.990 },
  { name: 'Azure Alp', short: 'AZA', c1: '#1463e6', c2: '#ff5fb0', c3: '#ffffff', pattern: 2, pace: 0.986 },
  { name: 'Northwind', short: 'NWD', c1: '#f2f3f5', c2: '#0a2a8a', c3: '#18b6ff', pattern: 0, pace: 0.984 },
  { name: 'Kestrel Motorsport', short: 'KES', c1: '#f4f4f4', c2: '#16171a', c3: '#e3001b', pattern: 1, pace: 0.981 },
  { name: 'Viper Volt', short: 'VPV', c1: '#0c0e0f', c2: '#15191a', c3: '#39ff14', pattern: 3, pace: 0.978 },
  { name: 'Stratos', short: 'STR', c1: '#10206b', c2: '#f4f6ff', c3: '#ff2a2a', pattern: 2, pace: 0.982 },
];

export const DRIVERS = [
  ['L. Marchetti', 0, 0.999], ['T. Okafor', 0, 0.994],
  ['A. Lindqvist', 1, 0.998], ['R. Castellanos', 1, 0.992],
  ['M. van Dijk', 2, 1.000], ['S. Nakagawa', 2, 0.993],
  ['J. Whitlock', 3, 0.997], ['P. Moreau', 3, 0.994],
  ['E. Brennan', 4, 0.995], ['D. Kowalczyk', 4, 0.990],
  ['F. Almeida', 5, 0.993], ['N. Haddad', 5, 0.989],
  ['C. Ashworth', 6, 0.992], ['Y. Tanaka', 6, 0.988],
  ['B. Lorenz', 7, 0.991], ['K. Mbeki', 7, 0.988],
  ['H. Sorensen', 8, 0.990], ['V. Petrov', 8, 0.986],
  ['G. Ferrand', 9, 0.991], ['O. Reyes', 9, 0.987],
];

// race numbers, one per seat in DRIVERS order
export const NUMBERS = [16, 27, 8, 61, 3, 40, 14, 52, 19, 88, 12, 73, 7, 35, 24, 46, 9, 66, 21, 58];
export const PLAYER_NUMBER = 77;

// `dry` and `soaked` are grip multipliers on a dry and a fully wet track.
export const COMPOUNDS = {
  soft: { label: 'S', color: '#ff3b30', mu: 1.80, wear: 1.7, dry: 1, soaked: 0.56 },
  medium: { label: 'M', color: '#ffd60a', mu: 1.73, wear: 1.0, dry: 1, soaked: 0.56 },
  hard: { label: 'H', color: '#f2f2f2', mu: 1.66, wear: 0.62, dry: 1, soaked: 0.54 },
  inter: { label: 'I', color: '#30d158', mu: 1.72, wear: 0.9, dry: 0.92, soaked: 0.82, dryWear: 3 },
  wet: { label: 'W', color: '#409cff', mu: 1.70, wear: 0.8, dry: 0.84, soaked: 0.87, dryWear: 4.5 },
};
export const isSlick = (c) => c === 'soft' || c === 'medium' || c === 'hard';

export const CAR = {
  mass: 800, L: 3.6, a: 1.93, b: 1.67, Iz: 1300, cgH: 0.28,
  ClA: 4.4, CdA: 1.22, aeroFront: 0.42,
  power: 690e3, boostPower: 120e3,
  gears: [27, 37, 47, 57, 67, 77, 86, 95],   // top speed of each gear in m/s
  redline: 12500, idle: 4000,
  brakeBias: 0.58,
  tyreB: 14, tyreC: 1.45,
};

export const DIFFICULTY = {
  Rookie: { ai: 0.966, sharp: 0.45, tc: 1, abs: 1, steerHelp: 1, grip: 1.05, brakeAssist: 1, line: true, steerAssist: 1, damage: 0 },
  Pro: { ai: 0.993, sharp: 0.78, tc: 1, abs: 1, steerHelp: 0.5, grip: 1.03, brakeAssist: 0, line: true, steerAssist: 0.5, damage: 0.6 },
  Elite: { ai: 1.035, sharp: 1, tc: 0.5, abs: 0.5, steerHelp: 0, grip: 1.0, brakeAssist: 0, line: false, steerAssist: 0, damage: 1 },
  Legend: { ai: 1.08, sharp: 1, tc: 0.5, abs: 0.5, steerHelp: 0, grip: 1.0, brakeAssist: 0, line: false, steerAssist: 0, damage: 1 },
};

export const QUALITY = {
  Low: { dpr: 1.3, shadow: 0, bloom: false, msaa: 0, ssr: 0, blur: 0, ao: 0, dof: 0, aniso: 2, far: 1600, lodHi: 0, lodMid: 45 },
  Medium: { tufts: 4000, dpr: 1.35, shadow: 2048, bloom: true, msaa: 4, ssr: 14, blur: 6, ao: 0, dof: 14, aniso: 8, far: 2400, lodHi: 11, lodMid: 60 },
  High: { tufts: 7000, dpr: 1.75, shadow: 2048, bloom: true, msaa: 4, ssr: 22, blur: 9, ao: 9, dof: 26, aniso: 8, far: 3000, lodHi: 14, lodMid: 75 },
  Ultra: { tufts: 14000, dpr: 2.0, shadow: 4096, bloom: true, msaa: 4, ssr: 36, blur: 14, ao: 16, dof: 44, aniso: 16, far: 3600, lodHi: 26, lodMid: 170 },
};

export const STEERING = { Soft: 0.72, Normal: 1, Sharp: 1.3 };

// Upgrades bought with credits in career mode. Each level changes the physics directly.
export const UPGRADES = {
  engine: { name: 'Engine', info: '+2.5% power', apply: (c, l) => { c.powerMul = 0.95 + 0.025 * l; } },
  aero: { name: 'Aero', info: '+3% downforce', apply: (c, l) => { c.aeroMul = 0.95 + 0.03 * l; } },
  chassis: { name: 'Chassis', info: '+1.2% grip', apply: (c, l) => { c.grip *= 0.985 + 0.012 * l; } },
  tyres: { name: 'Tyre care', info: '-10% wear', apply: (c, l) => { c.wearMul = 1.1 - 0.1 * l; } },
  crew: { name: 'Pit crew', info: '-0.25s stops', apply: (c, l) => { c.pitAdd = 0.7 - 0.25 * l; } },
};
export const UPGRADE_MAX = 5;
export const upgradeCost = (level) => 400 + level * 350;

// `sprint` adds a short Saturday race that sets the grid, `to` is the clock at the flag when the light changes during the race
export const SEASON = [
  { gp: 'Aeron Grand Prix', track: 0, laps: 5, time: 13.5, weather: 'Dry' },
  { gp: 'Voltis Harbour Night Race', track: 1, laps: 5, time: 21.5, weather: 'Dry' },
  { gp: 'Valdoro Speed Classic', track: 4, laps: 6, time: 15.5, weather: 'Dry', sprint: 1 },
  { gp: 'Kestrel Highland Grand Prix', track: 2, laps: 5, time: 10, weather: 'Changeable' },
  { gp: 'Porto Rocca Grand Prix', track: 6, laps: 5, time: 14.5, weather: 'Dry' },
  { gp: 'Lario Grand Prix', track: 8, laps: 5, time: 17.1, to: 19.3, weather: 'Dry', sprint: 1 },
  { gp: 'Valdenne Forest Grand Prix', track: 7, laps: 5, time: 13, weather: 'Changeable' },
  { gp: 'Halcyon Kazehara Grand Prix', track: 9, laps: 5, time: 15.4, weather: 'Dry', sprint: 1 },
  { gp: 'Orbital Dawn Grand Prix', track: 0, laps: 5, time: 7.4, weather: 'Fog' },
  { gp: 'Pyre Energy Storm Night', track: 3, laps: 5, time: 22, weather: 'Storm' },
  { gp: 'Neon Mile Grand Prix', track: 10, laps: 5, time: 21.8, weather: 'Dry', sprint: 1 },
  { gp: 'Overcut World Final', track: 5, laps: 7, time: 17.6, to: 20.8, weather: 'Dry' },
];
export const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const SLIDE = { Full: 1, Some: 0.5, Off: 0 };
export const ASSIST = { Full: 1, Some: 0.5, Off: 0 };
export const BRAKING = { Full: 2, Some: 1, Off: 0 };
