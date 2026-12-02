// Dune Ridge Rally — every tuning number, colour and rival profile in one place.
// The world is a fixed 2600x1800 desert; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const WORLD = { width: 3500, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid including the player. */
export const RACE = { laps: 3, cars: 6 };

/** Half the drivable width of the track, in world pixels. */
export const TRACK_HALF_WIDTH = 78;

/** The player's car: arcade top-down handling with a sandy off-track penalty. */
export const PLAYER = {
  length: 46,
  width: 24,
  accel: 430,
  brake: 760,
  reverseMax: 190,
  topSpeed: 640,
  offTrackTopSpeed: 330,
  offTrackAccel: 200,
  turnRate: 2.9,
  grip: 0.92,
};

/** The dry riverbed jump: a band of the track where a fast car goes airborne. */
export const JUMP = {
  // World point the riverbed crosses the track at; track.js turns it into a progress range.
  x: 1890,
  y: 2025,
  minSpeed: 420,
  airTime: 0.75,
};

/**
 * The five rivals. Each has a different handling personality so the field plays
 * differently: one grippy, one drifty, one fast on the straights, one steady
 * all-rounder, one slow starter that wakes up late.
 */
export const RIVALS = [
  { name: 'Sable',  color: '#e4572e', topSpeed: 600, accel: 430, grip: 0.97, corner: 0.94, offset: -34, style: 'grippy' },
  { name: 'Mirage', color: '#17a398', topSpeed: 660, accel: 380, grip: 0.80, corner: 0.80, offset: 30,  style: 'drifty' },
  { name: 'Comet',  color: '#f2c14e', topSpeed: 700, accel: 400, grip: 0.88, corner: 0.82, offset: -12, style: 'straight-line' },
  { name: 'Dune',   color: '#7b5ea7', topSpeed: 615, accel: 415, grip: 0.90, corner: 0.88, offset: 44,  style: 'steady' },
  { name: 'Ember',  color: '#c94f6d', topSpeed: 630, accel: 470, grip: 0.86, corner: 0.86, offset: 8,   style: 'late riser' },
];

export const PLAYER_CAR = {
  name: 'You', color: '#2e86ff',
  topSpeed: 640, accel: 430, grip: 0.92, corner: 0.9,
};

/** Control points of the ridge circuit, in world pixels, clockwise. */
export const TRACK_POINTS = [
  [675, 2025], [1485, 2052], [2295, 1998], [2902, 1755], [3105, 1282],
  [2835, 742], [2295, 472], [1620, 405], [945, 513], [607, 945], [742, 1485],
];

export const PALETTE = {
  sandLight: '#e8c88f',
  sand: '#dcb877',
  sandDark: '#c9a05e',
  duneShade: '#b98d4e',
  road: '#a97e46',
  roadEdge: '#f4e3c0',
  tyre: '#8a6534',
  riverbed: '#7d94a6',
  riverbedDark: '#5f7a8c',
  rock: '#8d7a63',
  cactus: '#4e7d4a',
  text: '#fff7e8',
  muted: '#e8d9b8',
  panel: 'rgba(40, 26, 10, 0.72)',
  panelEdge: 'rgba(255, 240, 200, 0.35)',
  checkDark: '#241a12',
  checkLight: '#fff7e8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best finish is kept between visits (this browser only). */
export const BEST_KEY = 'dune-ridge-rally.best';
