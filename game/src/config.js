// Neon Kart Rush — shared tuning constants.
export const TRACK_HALF_WIDTH = 7;          // metres from centre line to kerb
export const TOTAL_LAPS = 3;
export const PLAYER_MAX_SPEED = 34;         // m/s (~122 km/h on the dial)
export const BOOST_SPEED = 45;
export const PLAYER_ACCEL = 15;
export const BRAKE_DECEL = 26;
export const REVERSE_MAX = -8;
export const OFFTRACK_MAX = 15;             // grass drag ceiling
export const ITEM_RESPAWN = 6;              // seconds
export const SHIELD_TIME = 6;
export const TURBO_TIME = 2.5;
export const SPIN_TIME = 1.2;

// Fractions of lap length where a row of item boxes floats.
export const ITEM_ROWS = [0.16, 0.4, 0.63, 0.86];
export const ITEM_LANES = [-4.2, -1.4, 1.4, 4.2];

export const ITEMS = {
  turbo:  { name: 'Turbo',       icon: '🔥', color: '#ff9f1c' },
  shield: { name: 'Shield',      icon: '🛡️', color: '#37c8ff' },
  peel:   { name: 'Banana Peel', icon: '🍌', color: '#ffe93c' },
  rocket: { name: 'Rocket',      icon: '🚀', color: '#ff4d6d' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Grid order: index 0..3 are rivals, the player starts 5th.
export const RACERS = [
  { name: 'Vex',   body: 0xff3860, accent: 0xffe93c, helmet: 0x22223b },
  { name: 'Mira',  body: 0x9b5de5, accent: 0x00f5d4, helmet: 0xf15bb5 },
  { name: 'Koda',  body: 0x00bbf9, accent: 0xfefae0, helmet: 0x073b4c },
  { name: 'Zara',  body: 0xf9c74f, accent: 0xef476f, helmet: 0x5a189a },
  { name: 'You',   body: 0x06d6a0, accent: 0xffea00, helmet: 0xef476f },
];

export const DIFFICULTIES = {
  easy:   { label: 'Easy',   aiTop: [25.5, 27.5], aiAccel: 10.5, rubber: 0.05, itemRate: 0.35 },
  medium: { label: 'Medium', aiTop: [28.5, 30.5], aiAccel: 12.5, rubber: 0.07, itemRate: 0.6 },
  hard:   { label: 'Hard',   aiTop: [31.5, 33.5], aiAccel: 14.5, rubber: 0.09, itemRate: 0.9 },
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
// Shortest signed distance along a loop of length L.
export const wrapDelta = (d, L) => ((d % L) + L * 1.5) % L - L / 2;
export const fmtTime = (t) => {
  if (!isFinite(t) || t == null) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
