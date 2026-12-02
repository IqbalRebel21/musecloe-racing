// Track geometry: a closed Catmull-Rom spline sampled into a polyline, with the
// helpers the race needs — nearest point on the centreline, distance along the lap,
// checkpoints, and the racing line the AI follows.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleSpline() {
  const pts = [];
  const n = TRACK_POINTS.length;
  const per = Math.max(8, Math.floor(TRACK_SAMPLES / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let k = 0; k < per; k += 1) pts.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  return pts;
}

// Cumulative distance along the loop, so a car's progress is one number.
function cumulative(points) {
  const dist = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return dist;
}

export function createTrack() {
  const points = sampleSpline();
  const dist = cumulative(points);
  const length = dist[points.length];
  // Heading of each sample, from the next point on the loop.
  const heading = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  });
  // Four checkpoints split the lap into quarters; the finish line is sample 0.
  const checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(f * points.length));
  const bounds = { minX: 0, minY: 250, maxX: 3450, maxY: 2280 };

  // Nearest sample to (x, y), seeded by the car's last known index so the search
  // is a small local window instead of a full scan every step.
  function nearest(x, y, hint) {
    const span = 24;
    let best = hint;
    let bestD = Infinity;
    for (let k = -span; k <= span; k += 1) {
      const i = (hint + k + points.length) % points.length;
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the hint was stale (a reset, a big jump), fall back to a full scan.
    if (bestD > 260 * 260) {
      for (let i = 0; i < points.length; i += 1) {
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  function pointAt(index) {
    return points[((index % points.length) + points.length) % points.length];
  }

  function distanceAlong(index) {
    return dist[((index % points.length) + points.length) % points.length];
  }

  // Signed lateral offset from the centreline: positive is left of travel.
  function lateral(x, y, index) {
    const p = points[index];
    const h = heading[index];
    const dx = x - p[0];
    const dy = y - p[1];
    return -dx * Math.sin(h) + dy * Math.cos(h);
  }

  return {
    points, heading, length, checkpoints, bounds,
    halfWidth: TRACK_HALF_WIDTH,
    nearest, pointAt, distanceAlong, lateral,
  };
}
