// EMBERLINE GP — configuration: track shape, cars, race rules, colours.
// All original content, written for this entry. Units are world pixels and seconds;
// the display speed is derived from world speed (1 px/s ≈ 0.36 km/h at this scale).
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const BEST_KEY = 'emberline-gp-best-lap-ms';
export const TOTAL_KEY = 'emberline-gp-best-total-ms';

// Closed-loop circuit: control points of a Catmull-Rom spline, driven clockwise.
// The shape is the game's identity: a long start straight, a fast right-hander,
// a tight hairpin, an S-curve and a sweeping left back onto the straight.
export const TRACK_POINTS = [
  [292, 2118], [981, 2105], [1722, 2170], [2502, 2040], [3074, 1780],
  [3334, 1208], [3152, 636], [2606, 454], [2060, 636], [1540, 350],
  [890, 402], [396, 688], [136, 1208], [97, 1728],
];
export const TRACK_HALF_WIDTH = 118;
export const TRACK_SAMPLES = 720;

export const CARS = [
  { name: 'EMBER', color: '#ff4b2e', dark: '#a11f0e', driver: 'You', player: true },
  { name: 'AZURE', color: '#2e9bff', dark: '#0e4da1', driver: 'Mira', player: false },
  { name: 'LIME', color: '#8dff2e', dark: '#4a8f0e', driver: 'Koda', player: false },
  { name: 'VIOLET', color: '#c05cff', dark: '#6d1fa1', driver: 'Sable', player: false },
];

export const PHYSICS = {
  accel: 540,
  brake: 980,
  reverseMax: 190,
  topSpeed: 640,
  nitroTopSpeed: 760,
  nitroAccel: 320,
  drag: 0.42,
  gripRoad: 9.0,
  gripGrass: 3.2,
  gripDrift: 2.4,
  steerRate: 2.75,
  carRadius: 26,
};

// Sunset-ridge palette: dusk sky grass, warm asphalt, amber kerbs.
export const COLORS = {
  grassA: '#4d8a3f',
  grassB: '#467f39',
  sand: '#c9a86a',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  kerbRed: '#d8443a',
  kerbWhite: '#f2ede2',
  lineWhite: '#f5f1e6',
  lineYellow: '#f7c948',
  hudBg: 'rgba(12, 16, 24, 0.72)',
  hudText: '#ffffff',
  hudAccent: '#ffb03a',
};
